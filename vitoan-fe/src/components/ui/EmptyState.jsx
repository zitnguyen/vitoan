import { cn } from "../../lib/utils";

// Khung báo "chưa có gì" dùng chung: biểu tượng, một dòng chữ, có thể kèm nút.
export default function EmptyState({ icon: Icon, children, action, className }) {
  return (
    <div className={cn("flex flex-col items-center gap-2 rounded-3xl bg-white px-6 py-10 text-center shadow-elevation-1", className)}>
      {Icon && <Icon className="h-10 w-10 text-slate-300" />}
      <p className="font-bold text-slate-500">{children}</p>
      {action}
    </div>
  );
}
