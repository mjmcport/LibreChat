import { atom } from 'recoil';

const activeSkillIds = atom<string[]>({
  key: 'activeSkillIds',
  default: [],
});

export default {
  activeSkillIds,
};
