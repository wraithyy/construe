import { createConstrueForm } from "@construe/engine";
import { openaiProvider } from "@construe/provider-openai";
import {
  createConstrueFormRoute,
  createConstrueFormServerFn,
} from "@construe/server";
import { accidentReportModel, contactFormModel } from "../models.js";

const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) {
  throw new Error("OPENAI_API_KEY not set");
}

const engine = createConstrueForm({
  models: [contactFormModel, accidentReportModel],
  provider: openaiProvider({ apiKey }),
});

/** TanStack Start server function for SSR / loader usage. */
export const resolveIntent = createConstrueFormServerFn(engine);

/** Web Fetch handler exposed at /api/intent for client-side usage. */
export const intentRouteHandler = createConstrueFormRoute(engine);
