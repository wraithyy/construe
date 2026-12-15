import { createConstrueForm } from "@construe/engine";
import { openaiProvider } from "@construe/provider-openai";
import {
  createConstrueFormRoute,
  createConstrueFormServerFnHandlers,
} from "@construe/server";
import { createServerFn } from "@tanstack/react-start";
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
// createServerFn is called here, in app source, so Start's compiler can keep
// the handler and the provider SDK out of the browser bundle.
const handlers = createConstrueFormServerFnHandlers(engine);
export const resolveIntent = createServerFn({ method: "POST" })
  .inputValidator(handlers.inputValidator)
  .handler(handlers.handler);

/** Web Fetch handler exposed at /api/intent for client-side usage. */
export const intentRouteHandler = createConstrueFormRoute(engine);
