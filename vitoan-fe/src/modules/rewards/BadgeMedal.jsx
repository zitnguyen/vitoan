import { Img3D } from "../../lib/icons3d.jsx";
import { cn } from "../../lib/utils";
import { kindOf } from "./badgeMeta.js";

// Huy hiệu hình tròn: đã đạt thì viền màu theo loại, chưa đạt thì xám có ổ khoá.
export default function BadgeMedal({ badge, earned, size = "h-24 w-24", inner = "h-14 w-14", mark = true }) {
  const k = kindOf(badge);
  return (
    <div className="relative">
      <span className={cn("flex items-center justify-center rounded-full p-1.5", size, earned ? cn("bg-gradient-to-br shadow-lg", k.ring) : "bg-slate-200")}>
        <span className={cn("flex h-full w-full items-center justify-center rounded-full", earned ? "bg-white" : "bg-slate-100")}>
          <Img3D name={k.icon} className={cn(inner, !earned && "opacity-60 saturate-[.35]")} />
        </span>
      </span>
      {mark && <Img3D name={earned ? "check" : "lock"} className="absolute -bottom-1 -right-1 h-8 w-8" />}
    </div>
  );
}
