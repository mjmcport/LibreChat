import { Document, Types } from 'mongoose';

export type SkillScope = 'user' | 'org' | 'global';
export type SkillState =
  | 'candidate'
  | 'evaluating'
  | 'approved'
  | 'published'
  | 'blocked'
  | 'archived';

export interface ISkillSource {
  type: 'upload' | 'git' | 'marketplace';
  repoUrl?: string;
  repoPath?: string;
  branch?: string;
  commit?: string;
}

export interface ISkill extends Document {
  skillId: string;
  scope: SkillScope;
  ownerId?: Types.ObjectId;
  name: string;
  slug: string;
  description?: string;
  source: ISkillSource;
  state: SkillState;
  latestVersionId?: Types.ObjectId;
  publishedVersionId?: Types.ObjectId | null;
  forkingAllowed: boolean;
  forkedFromSkillId?: string;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
}
