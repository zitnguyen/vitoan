import Button from "./Button.jsx";

// Hiện khi tải dữ liệu thất bại, để không nhầm với "chưa có dữ liệu" hoặc quay vòng mãi.
export default function LoadError({ message = "Không thể tải dữ liệu", compact }) {
  return (
    <div role="alert" className={compact ? "flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-white p-4 text-center shadow-elevation-1" : "mx-auto max-w-md px-4 py-16 text-center"}>
      <p className="font-semibold text-slate-600">{message}</p>
      <Button className={compact ? undefined : "mt-4"} onClick={() => window.location.reload()}>
        Thử lại
      </Button>
    </div>
  );
}
