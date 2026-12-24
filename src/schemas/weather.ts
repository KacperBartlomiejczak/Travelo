import { z } from 'zod';

import { IataCodeSchema, IsoDateSchema, IsoDateTimeSchema } from './common.ts';

export const WeatherConditionSchema = z.enum(['clear', 'partly_cloudy', 'cloudy', 'wind', 'rain', 'thunderstorm', 'snow']);
export type WeatherCondition = z.infer<typeof WeatherConditionSchema>;

export const WeatherRequestSchema = z.object({
  airport: IataCodeSchema,
  /** null = the next 24 hours. */
  date: IsoDateSchema.nullable(),
});
export type WeatherRequest = z.infer<typeof WeatherRequestSchema>;

export const WeatherHourSchema = z.object({
  /** Destination-local time with offset. */
  time: IsoDateTimeSchema,
  temperatureC: z.number().min(-90).max(60),
  feelsLikeC: z.number().min(-120).max(90),
  condition: WeatherConditionSchema,
  isDaytime: z.boolean(),
  rainChance: z.number().int().min(0).max(100),
});
export type WeatherHour = z.infer<typeof WeatherHourSchema>;

export const WeatherResponseSchema = z.object({
  hours: z.array(WeatherHourSchema).min(1).max(24),
  fetchedAt: IsoDateTimeSchema,
});
export type WeatherResponse = z.infer<typeof WeatherResponseSchema>;

export const WeatherErrorSchema = z.object({
  error: z.enum(['invalid_input', 'unauthorized', 'limit_reached', 'upstream_failed']),
});
export type WeatherError = z.infer<typeof WeatherErrorSchema>;

// One page of Google Weather forecast/hours:lookup; protobuf JSON omits default values, hence the defaults.
const GoogleDegreesSchema = z.object({ degrees: z.number().default(0) });
export const GoogleForecastHoursSchema = z.object({
  forecastHours: z.array(
    z.object({
      displayDateTime: z.object({
        year: z.number().int(),
        month: z.number().int(),
        day: z.number().int(),
        hours: z.number().int().default(0),
        utcOffset: z.string().regex(/^-?\d+s$/).default('0s'),
      }),
      isDaytime: z.boolean().default(false),
      weatherCondition: z.object({ type: z.string() }),
      temperature: GoogleDegreesSchema,
      feelsLikeTemperature: GoogleDegreesSchema,
      precipitation: z.object({ probability: z.object({ percent: z.number().default(0) }) }),
    }),
  ),
  nextPageToken: z.string().optional(),
});
export type GoogleForecastHours = z.infer<typeof GoogleForecastHoursSchema>;
