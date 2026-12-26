import { vipAgentTypeChoices } from "@/features/admin/skill-lines/types";

export function VipAgentTypeOptions() {
  return (
    <>
      {vipAgentTypeChoices().map((type) => (
        <option key={type.key} value={type.key}>
          {type.name}
        </option>
      ))}
    </>
  );
}
