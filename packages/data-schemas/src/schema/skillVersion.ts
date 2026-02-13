import { Schema } from 'mongoose';
import type { ISkillVersion } from '~/types';

const skillVersionSchema = new Schema<ISkillVersion>(
  {
    skillId: {
      type: Schema.Types.ObjectId,
      ref: 'Skill',
      required: true,
      index: true,
    },
    version: {
      type: String,
      required: true,
      trim: true,
    },
    digest: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    frontmatter: {
      type: Schema.Types.Mixed,
      default: {},
    },
    body: {
      type: String,
      required: true,
    },
    compatibility: {
      type: Schema.Types.Mixed,
      default: {},
    },
    invocation: {
      type: Schema.Types.Mixed,
      default: {
        userInvocable: true,
        modelInvocable: true,
      },
    },
    estimatedTokens: {
      type: Number,
      default: undefined,
    },
    evaluation: {
      type: Schema.Types.Mixed,
      default: { status: 'pending' },
    },
    publishedAt: {
      type: Date,
      default: undefined,
    },
  },
  {
    timestamps: true,
  },
);

skillVersionSchema.index({ skillId: 1, version: 1 }, { unique: true });
skillVersionSchema.index({ skillId: 1, digest: 1 }, { unique: true });

export default skillVersionSchema;
