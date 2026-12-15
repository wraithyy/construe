import type { FormModel } from "@construe/form";
import { z } from "zod";

/** The forms registered in the docs Form Playground. The engine picks among them. */
export const MODELS: FormModel[] = [
  {
    id: "accident-report",
    label: "Accident Report",
    description: "Workplace accident documentation",
    useCases: ["accident", "injury", "workplace incident", "fell", "hurt"],
    schema: z.object({
      reporterName: z.string().optional(),
      date: z.string().optional(),
      location: z.string().optional(),
      injuryType: z.enum(["minor", "moderate", "severe"]).optional(),
      description: z.string().optional(),
    }),
    fields: [
      { id: "reporterName", type: "text", label: "Your Name", required: true },
      { id: "date", type: "date", label: "Date of Incident", required: true },
      { id: "location", type: "text", label: "Location", required: true },
      {
        id: "injuryType",
        type: "select",
        label: "Injury Severity",
        required: true,
        options: [
          { value: "minor", label: "Minor" },
          { value: "moderate", label: "Moderate" },
          { value: "severe", label: "Severe" },
        ],
      },
      {
        id: "description",
        type: "textarea",
        label: "What happened?",
        required: true,
      },
    ],
    rules: [],
  },
  {
    id: "support-ticket",
    label: "Support Ticket",
    description: "Customer support request",
    useCases: ["support", "help", "bug", "issue", "problem", "error", "broken"],
    schema: z.object({
      subject: z.string().optional(),
      priority: z.enum(["low", "medium", "high"]).optional(),
      category: z.enum(["billing", "technical", "account", "other"]).optional(),
      description: z.string().optional(),
    }),
    fields: [
      { id: "subject", type: "text", label: "Subject", required: true },
      {
        id: "priority",
        type: "select",
        label: "Priority",
        required: true,
        options: [
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" },
        ],
      },
      {
        id: "category",
        type: "select",
        label: "Category",
        required: true,
        options: [
          { value: "billing", label: "Billing" },
          { value: "technical", label: "Technical" },
          { value: "account", label: "Account" },
          { value: "other", label: "Other" },
        ],
      },
      {
        id: "description",
        type: "textarea",
        label: "Describe your issue",
        required: true,
      },
    ],
    rules: [],
  },
  {
    id: "leave-request",
    label: "Leave Request",
    description: "HR time-off request",
    useCases: ["vacation", "time off", "sick leave", "pto", "holiday"],
    schema: z.object({
      startDate: z.string().optional(),
      endDate: z.string().optional(),
      leaveType: z
        .enum(["vacation", "sick", "parental", "personal", "other"])
        .optional(),
      managerEmail: z.string().optional(),
      reason: z.string().optional(),
    }),
    fields: [
      { id: "startDate", type: "date", label: "Start Date", required: true },
      { id: "endDate", type: "date", label: "End Date", required: true },
      {
        id: "leaveType",
        type: "select",
        label: "Leave Type",
        required: true,
        options: [
          { value: "vacation", label: "Vacation" },
          { value: "sick", label: "Sick Leave" },
          { value: "parental", label: "Parental Leave" },
          { value: "personal", label: "Personal" },
          { value: "other", label: "Other" },
        ],
      },
      {
        id: "managerEmail",
        type: "email",
        label: "Manager Email",
        required: true,
      },
      { id: "reason", type: "textarea", label: "Reason", required: false },
    ],
    rules: [],
  },
  {
    id: "travel-booking",
    label: "Travel Booking",
    description: "Flight or trip booking request",
    useCases: ["flight", "trip", "travel", "vacation booking", "fly to"],
    schema: z.object({
      origin: z.string().optional(),
      destination: z.string().optional(),
      departureDate: z.string().optional(),
      returnDate: z.string().optional(),
      passengers: z.number().optional(),
      travelClass: z.enum(["economy", "business", "first"]).optional(),
    }),
    fields: [
      { id: "origin", type: "text", label: "From", required: true },
      { id: "destination", type: "text", label: "To", required: true },
      {
        id: "departureDate",
        type: "date",
        label: "Departure Date",
        required: true,
      },
      {
        id: "returnDate",
        type: "date",
        label: "Return Date",
        required: false,
      },
      {
        id: "passengers",
        type: "number",
        label: "Passengers",
        required: true,
      },
      {
        id: "travelClass",
        type: "select",
        label: "Class",
        required: true,
        options: [
          { value: "economy", label: "Economy" },
          { value: "business", label: "Business" },
          { value: "first", label: "First Class" },
        ],
      },
    ],
    rules: [],
  },
  {
    id: "job-application",
    label: "Job Application",
    description: "Candidate intake form",
    useCases: ["job", "apply", "application", "position", "resume", "cv"],
    schema: z.object({
      fullName: z.string().optional(),
      position: z.string().optional(),
      yearsExperience: z.number().optional(),
      portfolioUrl: z.string().optional(),
      coverLetter: z.string().optional(),
    }),
    fields: [
      { id: "fullName", type: "text", label: "Full Name", required: true },
      {
        id: "position",
        type: "text",
        label: "Position Applied For",
        required: true,
      },
      {
        id: "yearsExperience",
        type: "number",
        label: "Years of Experience",
        required: true,
      },
      {
        id: "portfolioUrl",
        type: "text",
        label: "Portfolio / LinkedIn URL",
        required: false,
      },
      {
        id: "coverLetter",
        type: "textarea",
        label: "Cover Letter",
        required: true,
      },
    ],
    rules: [],
  },
  {
    id: "restaurant-reservation",
    label: "Restaurant Reservation",
    description: "Table booking at a restaurant",
    useCases: ["reservation", "table", "dinner", "book", "restaurant"],
    schema: z.object({
      date: z.string().optional(),
      time: z.string().optional(),
      partySize: z.number().optional(),
      dietaryRestrictions: z
        .enum(["none", "vegetarian", "vegan", "gluten-free", "halal"])
        .optional(),
      specialRequest: z.string().optional(),
    }),
    fields: [
      { id: "date", type: "date", label: "Date", required: true },
      {
        id: "time",
        type: "text",
        label: "Time (e.g. 19:00)",
        required: true,
      },
      {
        id: "partySize",
        type: "number",
        label: "Party Size",
        required: true,
      },
      {
        id: "dietaryRestrictions",
        type: "select",
        label: "Dietary Restrictions",
        required: false,
        options: [
          { value: "none", label: "None" },
          { value: "vegetarian", label: "Vegetarian" },
          { value: "vegan", label: "Vegan" },
          { value: "gluten-free", label: "Gluten-Free" },
          { value: "halal", label: "Halal" },
        ],
      },
      {
        id: "specialRequest",
        type: "textarea",
        label: "Special Request",
        required: false,
      },
    ],
    rules: [],
  },
  {
    id: "insurance-claim",
    label: "Insurance Claim",
    description: "Insurance claim filing",
    useCases: ["claim", "insurance", "damage", "loss", "policy"],
    schema: z.object({
      policyNumber: z.string().optional(),
      claimType: z.enum(["auto", "home", "health", "travel"]).optional(),
      incidentDate: z.string().optional(),
      lossAmount: z.number().optional(),
      description: z.string().optional(),
    }),
    fields: [
      {
        id: "policyNumber",
        type: "text",
        label: "Policy Number",
        required: true,
      },
      {
        id: "claimType",
        type: "select",
        label: "Claim Type",
        required: true,
        options: [
          { value: "auto", label: "Auto" },
          { value: "home", label: "Home" },
          { value: "health", label: "Health" },
          { value: "travel", label: "Travel" },
        ],
      },
      {
        id: "incidentDate",
        type: "date",
        label: "Incident Date",
        required: true,
      },
      {
        id: "lossAmount",
        type: "number",
        label: "Estimated Loss Amount ($)",
        required: true,
      },
      {
        id: "description",
        type: "textarea",
        label: "Description of Incident",
        required: true,
      },
    ],
    rules: [],
  },
];

// Written the way people actually type, to show the input need not be tidy.
export const EXAMPLE_INTENTS = [
  {
    label: "Accident",
    intent:
      "Ugh, I fell off a ladder in the warehouse yesterday and hurt my wrist. Pretty minor, honestly.",
  },
  {
    label: "Support",
    intent:
      "Hey, your billing page keeps throwing some error when I try to change my card. It's a high priority for us, we can't pay.",
  },
  {
    label: "Leave",
    intent:
      "I'm wiped, I need some time off. Thinking vacation starting tomorrow, my manager is jane@company.com.",
  },
  {
    label: "Travel",
    intent:
      "We're planning a trip, just the two of us, flying from Prague to Tokyo next month. Economy is totally fine.",
  },
  {
    label: "Job",
    intent:
      "Saw you're hiring. I'd love to apply for the senior frontend engineer position, been doing this for about 7 years.",
  },
  {
    label: "Dinner",
    intent:
      "Can we get a table for 4 tonight? One of us is vegetarian, by the way.",
  },
  {
    label: "Claim",
    intent:
      "Some guy hit my car in a parking lot yesterday, so I need to sort out an auto insurance claim. Policy is ABC-123.",
  },
];
