import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Branch } from "@/lib/branches.functions";

const ALL = "all";

export function BranchSelect({
  branches,
  value,
  onChange,
  allowAll,
  id,
  className,
}: {
  branches: Branch[];
  value: string | undefined;
  onChange: (branchId: string | undefined) => void;
  allowAll?: boolean;
  id?: string;
  className?: string;
}) {
  return (
    <Select
      value={value ?? (allowAll ? ALL : "")}
      onValueChange={(next) => onChange(next === ALL ? undefined : next)}
    >
      <SelectTrigger id={id} aria-label="Branch" className={className ?? "h-10 w-full bg-card sm:w-56"}>
        <SelectValue placeholder="Choose a branch" />
      </SelectTrigger>
      <SelectContent>
        {allowAll ? <SelectItem value={ALL}>All branches</SelectItem> : null}
        {branches.map((branch) => (
          <SelectItem key={branch.id} value={branch.id}>
            {branch.name}
            {branch.isActive ? "" : " (inactive)"}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
