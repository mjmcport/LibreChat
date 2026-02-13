import skillVersionSchema from '~/schema/skillVersion';
import type { ISkillVersion } from '~/types';

/**
 * Creates or returns the SkillVersion model using the provided mongoose instance and schema
 */
export function createSkillVersionModel(mongoose: typeof import('mongoose')) {
  return (
    mongoose.models.SkillVersion || mongoose.model<ISkillVersion>('SkillVersion', skillVersionSchema)
  );
}
