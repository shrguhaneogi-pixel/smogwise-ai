import { z } from "zod";

export const placeSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(1).max(100),
  region: z.string().trim().min(1).max(100).optional(),
  country: z.string().trim().min(1).max(100),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const clockSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const profileSchema = z.strictObject({
  householdSize: z.number().int().min(1).max(20),
  children: z.boolean(),
  olderAdults: z.boolean(),
  commute: z.enum(["car", "motorbike", "transit", "walk", "cycle", "home"]),
  commuteTime: clockSchema,
  activity: z.enum(["exercise", "walking", "play", "errands", "none"]),
  activityTime: clockSchema,
  budget: z.enum(["no-spend", "low", "flexible"]),
  exhaustFan: z.boolean(),
  purifier: z.boolean(),
});

export const plannerRequestSchema = z.strictObject({
  place: placeSchema,
  profile: profileSchema,
  mode: z.enum(["live", "demo"]),
});

export const timestampSchema = z.number().int().positive();
export const aqiSchema = z.number().int().nonnegative().max(3000).nullable();
export const concentrationSchema = z.number().nonnegative().max(10000).nullable();
export const timezoneSchema = z.string().trim().min(1).max(80);
const reading = z.object({
  time: timestampSchema,
  aqi: aqiSchema,
  pm25: concentrationSchema,
  pm10: concentrationSchema,
});
export const forecastSchema = z.object({
  status: z.enum(["fresh", "stale", "demo"]),
  timezone: timezoneSchema,
  fetchedAt: timestampSchema,
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  current: reading.nullable(),
  hours: z.array(reading).min(1).max(26),
});

export const periodSchema = z.enum(["morning", "afternoon", "evening"]);
export const actionSchema = z.object({
  id: z.string().max(60),
  period: periodSchema,
  when: z.string().min(1).max(100),
  what: z.string().min(1).max(200),
  why: z.string().min(1).max(350),
  impact: z.string().min(1).max(200),
  kind: z.enum(["exposure", "emissions"]),
  source: z.enum(["airnow", "indoor", "cooking", "filtration", "transport"]),
});

export const planSchema = z.object({
  source: z.enum(["ai", "rules", "demo"]),
  forecastStatus: z.enum(["fresh", "stale", "unavailable", "demo"]),
  localDate: forecastSchema.shape.localDate.nullable(),
  note: z.string().max(280),
  actions: z.array(actionSchema).min(3).max(8),
});

export type Place = z.infer<typeof placeSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type Forecast = z.infer<typeof forecastSchema>;
export type Reading = z.infer<typeof reading>;
export type Period = z.infer<typeof periodSchema>;
export type Action = z.infer<typeof actionSchema>;
export type Plan = z.infer<typeof planSchema>;
