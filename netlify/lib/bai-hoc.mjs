// Chọn danh sách bài và tiến độ theo khóa: Hoa khô lấy từ course.mjs (giữ nguyên), Biển lấy từ khoa-bien.mjs.
import * as hoaKho from "./course.mjs";
import * as bien from "./khoa-bien.mjs";

export const lessonsFor = (course) => (course?.id === "bien" ? bien : hoaKho);
