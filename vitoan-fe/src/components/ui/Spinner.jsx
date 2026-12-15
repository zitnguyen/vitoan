import { cn } from "../../lib/utils";

export default function Spinner({ className }) {
  return (
    <div
      className={cn(
        "spinner h-8 w-8 rounded-full border-4 border-slate-200 border-t-primary",
        className
      )}
      role="status"
      aria-label="Đang tải"
    />
  );
}
