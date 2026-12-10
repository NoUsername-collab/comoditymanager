import { ORDER_MAX_LINES, ORDER_MAX_QUANTITY, ORDER_NOTE_MAX } from "./order";
import { z } from "zod";
import {
  GUEST_QUICK_REQUEST_KINDS,
  GUEST_RECEPTION_REQUEST_MAX,
} from "@/domain/guest-app/reception-request";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "invalid_date");

export const guestPrecheckinInputSchema = z.object({
  accessCode: z.string().min(8).max(32),
  lastName: z.string().trim().min(1).max(100),
  firstName: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(1).max(32),
  email: z.union([z.literal(""), z.string().trim().max(254).email()]).optional(),
  documentType: z.enum(["ci", "pasaport", "permis"]).optional(),
  documentNumber: z.string().trim().max(64).optional(),
  nationalId: z.string().trim().max(32).optional(),
  birthDate: z.union([z.literal(""), isoDateSchema]).optional(),
  nationality: z.string().trim().max(64).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export const guestGreenStayInputSchema = z.object({
  accessCode: z.string().min(8).max(32),
  skipDate: isoDateSchema,
  note: z.string().trim().max(500).optional(),
});

export const guestReceptionRequestInputSchema = z
  .object({
    accessCode: z.string().min(8).max(32),
    kind: z.enum(["message", ...GUEST_QUICK_REQUEST_KINDS]).default("message"),
    message: z.string().trim().max(GUEST_RECEPTION_REQUEST_MAX),
  })
  .refine((input) => input.kind !== "message" || input.message.length >= 2, {
    path: ["message"],
  });

export const guestFeedbackInputSchema = z.object({
  accessCode: z.string().min(8).max(32),
  stars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000),
});

export const guestOrderInputSchema = z.object({
  accessCode: z.string().min(8).max(32),
  lines: z
    .array(
      z.object({
        itemId: z.string().uuid(),
        quantity: z.number().int().min(1).max(ORDER_MAX_QUANTITY),
      }),
    )
    .min(1)
    .max(ORDER_MAX_LINES),
  note: z.string().trim().max(ORDER_NOTE_MAX).default(""),
});

export const guestOrderCancelSchema = z.object({
  accessCode: z.string().min(8).max(32),
  orderId: z.string().uuid(),
});
