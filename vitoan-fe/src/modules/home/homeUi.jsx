import { Link } from "react-router-dom";
import { ChevronRight } from "../../components/ui/icons.jsx";
import { Img3D } from "../../lib/icons3d.jsx";

export const NAVY = "#0b2340";

export const CARD = "rounded-[1.25rem] bg-white shadow-[0_14px_40px_-18px_rgba(11,35,64,0.28)]";

export function SectionTitle({ icon, children, to, linkText = "Xem tất cả" }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 font-display text-xl font-black" style={{ color: NAVY }}>
        {icon && <Img3D name={icon} className="h-7 w-7" />} {children}
      </h2>
      {to && (
        <Link to={to} className="flex items-center gap-0.5 text-sm font-extrabold text-primary hover:underline">
          {linkText} <ChevronRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}
