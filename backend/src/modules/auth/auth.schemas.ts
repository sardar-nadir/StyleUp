import { z } from "zod";

import { PUBLIC_ROLES } from "./roles";

/** For registration and any other user-supplied role. ADMIN is not accepted. */
export const publicRoleSchema = z.enum(PUBLIC_ROLES);
