import { Schema } from 'mongoose';
import type { ISkill } from '~/types';

const skillSchema = new Schema<ISkill>(
  {
    skillId: {
      type: String,
      index: true,
      unique: true,
      required: true,
    },
    scope: {
      type: String,
      enum: ['user', 'org', 'global'],
      default: 'user',
      required: true,
      index: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      default: undefined,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      default: undefined,
    },
    source: {
      type: Schema.Types.Mixed,
      default: { type: 'upload' },
      required: true,
    },
    state: {
      type: String,
      enum: ['candidate', 'evaluating', 'approved', 'published', 'blocked', 'archived'],
      default: 'candidate',
      required: true,
      index: true,
    },
    latestVersionId: {
      type: Schema.Types.ObjectId,
      ref: 'SkillVersion',
      default: undefined,
    },
    publishedVersionId: {
      type: Schema.Types.ObjectId,
      ref: 'SkillVersion',
      default: null,
    },
    forkingAllowed: {
      type: Boolean,
      default: true,
    },
    forkedFromSkillId: {
      type: String,
      default: undefined,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: undefined,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: undefined,
    },
  },
  {
    timestamps: true,
  },
);

skillSchema.index({ scope: 1, ownerId: 1, slug: 1 });

export default skillSchema;
