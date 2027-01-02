"use client";

import { useEffect, useRef, useState } from "react";

import {
  discardImage,
  storageIsFull,
  uploadImage,
  uploadProblem,
} from "./profile-photo";

/** Photos sent at once. The server still checks them one at a time. */
const PARALLEL = 3;

export type PhotoUpload = {
  key: string;
  /** A local preview of the chosen file, shown before it is uploaded. */
  preview: string;
  status: "waiting" | "uploading" | "checking" | "ready" | "failed";
  /** How much has been sent, from 0 to 100. */
  progress: number;
  /** The verified asset, once ready. */
  id?: string;
  problem?: string;
  /** False when the photo itself can't be used, so trying again won't help. */
  canRetry?: boolean;
};

type Job = { file: Blob; preview: string; abort: AbortController; id?: string };

/**
 * Photos being added to a Look or a booking, in the order they were chosen.
 * Each has its own progress and can be removed or tried again. Photos that were
 * never saved with something are deleted when the screen closes.
 */
export function usePhotoUploads(
  purpose: "portfolio" | "appointment_reference",
) {
  const [uploads, setUploads] = useState<PhotoUpload[]>([]);
  const jobs = useRef(new Map<string, Job>());
  const queue = useRef<string[]>([]);
  const active = useRef(0);
  const limit = useRef(PARALLEL);

  useEffect(() => {
    const all = jobs.current;
    return () => {
      for (const job of all.values()) drop(job);
      all.clear();
    };
  }, []);

  function patch(key: string, change: Partial<PhotoUpload>) {
    setUploads((list) =>
      list.map((item) => (item.key === key ? { ...item, ...change } : item)),
    );
  }

  async function send(key: string, job: Job) {
    active.current++;
    patch(key, { status: "uploading", progress: 0 });
    try {
      const { id } = await uploadImage(
        job.file,
        purpose,
        undefined,
        purpose === "portfolio" ? "public" : "private",
        {
          signal: job.abort.signal,
          onProgress: (sent) =>
            patch(key, {
              status: sent < 1 ? "uploading" : "checking",
              progress: Math.round(sent * 100),
            }),
        },
      );
      job.id = id;
      patch(key, { status: "ready", id });
    } catch (error) {
      if (job.abort.signal.aborted) return;
      // Each photo on its way reserves extra space until it is checked, so
      // near the limit they still fit one after another.
      if (storageIsFull(error) && active.current > 1) {
        limit.current = 1;
        queue.current.unshift(key);
        patch(key, { status: "waiting" });
      } else patch(key, { status: "failed", ...uploadProblem(error) });
    } finally {
      active.current--;
      next();
    }
  }

  function next() {
    while (active.current < limit.current && queue.current.length) {
      const key = queue.current.shift()!;
      const job = jobs.current.get(key);
      if (job) void send(key, job);
    }
  }

  return {
    uploads,
    busy: uploads.some(
      ({ status }) => status !== "ready" && status !== "failed",
    ),
    failed: uploads.some(({ status }) => status === "failed"),
    add(files: Blob[]) {
      const added = files.map((file): PhotoUpload => {
        const key = crypto.randomUUID();
        const preview = URL.createObjectURL(file);
        jobs.current.set(key, { file, preview, abort: new AbortController() });
        queue.current.push(key);
        return { key, preview, status: "waiting", progress: 0 };
      });
      setUploads((list) => [...list, ...added]);
      next();
    },
    retry(key: string) {
      patch(key, { status: "waiting", problem: undefined });
      queue.current.push(key);
      next();
    },
    remove(key: string) {
      const job = jobs.current.get(key);
      if (job) drop(job);
      jobs.current.delete(key);
      setUploads((list) => list.filter((item) => item.key !== key));
    },
    /** The photos now belong to a saved Look or a sent request. */
    keep() {
      for (const job of jobs.current.values()) job.id = undefined;
    },
  };
}

/** Stops a photo on its way, or deletes it when it already arrived. */
function drop(job: Job) {
  job.abort.abort();
  URL.revokeObjectURL(job.preview);
  if (job.id) void discardImage(job.id);
}
