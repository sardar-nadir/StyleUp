# Feed

GlowFeed: the public stream of published Looks. Read-only over `looks`,
`look_media` and `media_assets`; owns no tables. Uses keyset pagination
(`published_at DESC, id DESC`) backed by the partial indexes `looks_feed_idx` and
`looks_world_feed_idx`. Only Looks that are published, public and whose media is
verified and public may appear. The Looks read service supplies feed, Look
list and portfolio responses using one page query and batched image and service
queries.
