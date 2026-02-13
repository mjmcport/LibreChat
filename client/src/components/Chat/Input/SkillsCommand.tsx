import type React from 'react';
import MentionItem from './MentionItem';

export type SkillCommandOption = {
  id: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  type: 'skill';
};

export default function SkillsCommand({
  index,
  skill,
  style,
  isActive,
  onClick,
}: {
  index: number;
  skill: SkillCommandOption;
  style: React.CSSProperties;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <MentionItem
      index={index}
      type="prompt"
      style={style}
      onClick={onClick}
      name={skill.label}
      icon={skill.icon}
      description={`Skill: ${skill.description ?? ''}`}
      isActive={isActive}
    />
  );
}
