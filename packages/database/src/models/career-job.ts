import { Schema, model, models, type InferSchemaType, type Model, Types } from 'mongoose';

export const CAREER_JOB_STATUSES = ['NEW', 'SAVED', 'APPLIED', 'DISMISSED'] as const;
export type CareerJobStatus = (typeof CAREER_JOB_STATUSES)[number];

/** A job posting from an MNC career site, scored against the resume profile. */
const CareerJobSchema = new Schema(
  {
    firm: { type: String, required: true, index: true },
    source: { type: String, required: true },
    externalId: { type: String, required: true },
    title: { type: String, required: true },
    location: { type: String, default: '' },
    url: { type: String, required: true },
    /** YYYY-MM-DD as published by the career site. */
    postedAt: String,
    score: { type: Number, required: true, index: true },
    fit: { type: String, enum: ['EXCELLENT', 'GOOD', 'STRETCH', 'LOW'], required: true },
    breakdown: {
      skills: Number,
      role: Number,
      experience: Number,
      location: Number,
    },
    matchedSkills: { type: [String], default: [] },
    gapSkills: { type: [String], default: [] },
    requiredYears: Number,
    reasons: { type: [String], default: [] },
    hasDescription: { type: Boolean, default: false },
    /** The user's own tracking state; never overwritten by a refresh. */
    status: { type: String, enum: CAREER_JOB_STATUSES, default: 'NEW', index: true },
    /** False once a refresh no longer finds the posting on the career site. */
    active: { type: Boolean, default: true, index: true },
    lastSeenAt: { type: Date, required: true },
  },
  { timestamps: true, collection: 'career_jobs' },
);

CareerJobSchema.index({ source: 1, externalId: 1 }, { unique: true });

export type CareerJobDocument = InferSchemaType<typeof CareerJobSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const CareerJobModel: Model<CareerJobDocument> =
  (models.CareerJob as Model<CareerJobDocument>) ||
  model<CareerJobDocument>('CareerJob', CareerJobSchema);
