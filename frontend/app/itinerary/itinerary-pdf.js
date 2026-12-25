import { mealLabel, minuteOfDay, scheduleDate, timedActivities } from "./schedule-data.js";

const width = 595;
const height = 842;
const margin = 36;
const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const vietnameseDate = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
const weekday = new Intl.DateTimeFormat("vi-VN", { weekday: "long" });
const transportModes = { flight: "Máy bay", car: "Ô tô riêng", coach: "Xe khách / limousine", train: "Tàu hỏa" };
const ink = "#211a35";
const purple = "#50399b";
const muted = "#514964";

// PDF pages each embed one JPEG rendered by the browser, including Vietnamese glyphs.
function pdfDocument(images, pixelWidth, pixelHeight) {
  const encoder = new TextEncoder();
  const parts = [];
  const offsets = [0];
  let length = 0;
  function write(value) {
    const bytes = typeof value === "string" ? encoder.encode(value) : value;
    parts.push(bytes);
    length += bytes.byteLength;
  }
  function object(id, content, data) {
    offsets[id] = length;
    write(`${id} 0 obj\n${content}\n`);
    if (data) {
      write("stream\n");
      write(data);
      write("\nendstream\n");
    }
    write("endobj\n");
  }
  write("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  const pages = images.map((_, index) => `${3 + index * 3} 0 R`);
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.join(" ")}] >>`);
  images.forEach((image, index) => {
    const id = 3 + index * 3;
    const commands = encoder.encode(`q ${width} 0 0 ${height} 0 0 cm /Image Do Q\n`);
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Image ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
    object(id + 1, `<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.byteLength} >>`, image);
    object(id + 2, `<< /Length ${commands.byteLength} >>`, commands);
  });
  const xref = length;
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) write(`${String(offset).padStart(10, "0")} 00000 n \n`);
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

export async function downloadItineraryPdf(turn, customerName) {
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const context = canvas.getContext("2d");
  context.scale(2, 2);
  context.textBaseline = "top";
  const pages = [];
  const contentWidth = width - 2 * margin;
  const bottom = height - 66;
  const title = turn.destination_name || turn.name;
  const localDate = (value) => new Date(value + "T12:00:00");
  const dateLabel = (value) => vietnameseDate.format(localDate(value));
  const budget = turn.plan ? turn.budget : null;
  const origin = budget?.origin || turn.origin;
  const destination = turn.destination_name || turn.destination;
  const days = turn.plan?.days ?? [];
  let y;

  function rectangle(color, x, top, w, h) {
    context.fillStyle = color;
    context.fillRect(x, top, w, h);
  }

  function font(size, bold) {
    context.font = (bold ? "700 " : "400 ") + size + "px Arial, sans-serif";
  }

  function wrap(value, size, maxWidth, bold = false) {
    font(size, bold);
    const lines = [];
    let current = "";
    for (const word of value.trim().split(/\s+/)) {
      const next = current ? current + " " + word : word;
      if (current && context.measureText(next).width > maxWidth) {
        lines.push(current);
        current = word;
      } else current = next;
    }
    if (current) lines.push(current);
    return lines;
  }

  function text(lines, x, top, size, color = ink, bold = false) {
    font(size, bold);
    context.fillStyle = color;
    lines.forEach((line, index) => context.fillText(line, x, top + index * (size + 4)));
    return lines.length * (size + 4);
  }

  function startPage(first = false) {
    rectangle("#ffffff", 0, 0, width, height);
    rectangle(purple, 0, 0, width, first ? 132 : 66);
    text(["SMART TRAVEL"], margin, first ? 24 : 16, 10, "#eee9ff", true);
    if (first) {
      text(["Lịch trình chuyến đi"], margin, 44, 14, "#eee9ff");
      const titleSize = wrap(title, 32, contentWidth, true).length > 1 ? 22 : 32;
      text(wrap(title, titleSize, contentWidth, true), margin, 67, titleSize, "#ffffff", true);
    } else {
      text(wrap(title, 14, contentWidth, true).slice(0, 2), margin, 31, 14, "#ffffff", true);
    }
    y = first ? 151 : 83;
  }

  async function savePage() {
    rectangle("#dfd9ef", margin, height - 55, contentWidth, 1);
    if (days.length) text(["Khung giờ tham quan và ăn uống là giờ gợi ý."], margin, height - 43, 9, muted);
    const number = "Trang " + (pages.length + 1);
    font(9, true);
    text([number], width - margin - context.measureText(number).width, height - 43, 9, purple, true);
    const jpeg = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Không thể tạo trang PDF.")), "image/jpeg", 0.92);
    });
    pages.push(new Uint8Array(await jpeg.arrayBuffer()));
  }

  function infoGrid(items) {
    const columnWidth = contentWidth / 2;
    for (let index = 0; index < items.length; index += 2) {
      const pair = items.slice(index, index + 2).map(([label, value]) => [label, wrap(value, 12, columnWidth - 24, true)]);
      const rowHeight = 35 + Math.max(...pair.map(([, lines]) => lines.length)) * 16;
      rectangle("#f4f1fb", margin, y, contentWidth, rowHeight);
      pair.forEach(([label, lines], column) => {
        const x = margin + column * columnWidth + 12;
        text([label], x, y + 9, 10, purple);
        text(lines, x, y + 24, 12, ink, true);
      });
      y += rowHeight + 2;
    }
  }

  const duration = turn.start_date && turn.end_date
    ? Math.round((Date.parse(turn.end_date) - Date.parse(turn.start_date)) / 86_400_000) + 1 : days.length;
  const route = origin ? `${origin} → ${destination}` : destination;
  const mode = transportModes[budget?.transport_mode];
  const price = turn.plan ? budget?.total : turn.budget;
  const info = [
    ["Khách hàng", customerName?.trim() || "Chưa có tên"],
    ["Hành trình", route],
    ["Khởi hành", turn.start_date ? dateLabel(turn.start_date) : "Chưa chọn ngày"],
    ["Kết thúc", turn.end_date ? dateLabel(turn.end_date) : "Chưa chọn ngày"],
    ["Thời lượng", duration ? duration + " ngày" + (budget?.people ? ` · ${budget.people} người` : "") : "Chưa xác định"],
    ["Phương tiện", mode ? mode + (budget.estimated_fields?.includes("transport_mode") ? " (đề xuất)" : "") : "Chưa chọn"],
  ];
  if (price != null) {
    info.push(["Dự trù chi phí", money.format(price)]);
    if (budget && budget.intercity == null) info.push(["Chi phí khứ hồi", "Chưa bao gồm trong dự trù"]);
  }
  startPage(true);
  infoGrid(info);
  y += 16;

  const detailWidth = contentWidth - 123;
  function scheduleRow(time, name, type, suggestion, isBreak = false) {
    const names = wrap(name, isBreak ? 10 : 12, detailWidth, !isBreak);
    const notes = suggestion ? wrap(suggestion, 10, detailWidth) : [];
    const rowHeight = Math.max(isBreak ? 27 : 40, 16 + names.length * (isBreak ? 14 : 16)
      + notes.length * 14 + (type ? 14 : 0));
    return { time, names, type, notes, rowHeight, isBreak };
  }

  function drawRow(row) {
    const { time, names, type, notes, rowHeight, isBreak } = row;
    rectangle(isBreak ? "#f7f5fa" : "#ffffff", margin, y, contentWidth, rowHeight);
    rectangle("#e5e0ef", margin, y + rowHeight - 1, contentWidth, 1);
    text([time], margin + 11, y + 9, 10, isBreak ? muted : purple, !isBreak);
    let top = y + 8;
    if (type) top += text([type], margin + 110, top, 10, purple);
    top += text(names, margin + 110, top, isBreak ? 10 : 12, ink, !isBreak);
    if (notes.length) text(notes, margin + 110, top, 10, muted);
    y += rowHeight;
  }

  function dayHeading(heading) {
    rectangle("#ede7fa", margin, y, contentWidth, 31);
    text([heading], margin + 11, y + 8, 12, purple, true);
    y += 31;
    text(["Giờ gợi ý"], margin + 11, y + 7, 9, muted, true);
    text(["Hoạt động và ghi chú"], margin + 110, y + 7, 9, muted, true);
    y += 23;
  }

  for (const day of days) {
    const iso = turn.start_date && scheduleDate(turn.start_date, day.day);
    const heading = [`Ngày ${day.day}`, iso && weekday.format(localDate(iso)), iso && dateLabel(iso)].filter(Boolean).join(" · ");
    const activities = timedActivities(day);
    const rows = activities.flatMap((activity, index) => {
      const time = [activity.time, activity.end_time].filter(Boolean).join(" – ") || activity.period || "Chưa có giờ";
      const type = mealLabel(activity) || (activity.kind === "visit" ? "Tham quan" : "");
      const nextStart = activities[index + 1]?.time;
      const rows = [scheduleRow(time, activity.place, type, activity.suggestion)];
      if (activity.end_time && nextStart && minuteOfDay(nextStart) - minuteOfDay(activity.end_time) >= 45) {
        rows.push(scheduleRow(`${activity.end_time} – ${nextStart}`, "Nghỉ ngơi hoặc di chuyển", "", "", true));
      }
      return rows;
    });
    if (!rows.length) rows.push(scheduleRow("—", "Thời gian tự do", "", ""));
    const dayHeight = 54 + rows.reduce((total, row) => total + row.rowHeight, 0);
    if (y + 54 + rows[0].rowHeight > bottom || (y > 360 && y + dayHeight > bottom && dayHeight <= bottom - 83)) {
      await savePage();
      startPage();
    }
    dayHeading(heading);
    for (const row of rows) {
      if (y + row.rowHeight > bottom) {
        await savePage();
        startPage();
        dayHeading(heading + " (tiếp)");
      }
      drawRow(row);
    }
    y += 14;
  }

  if (!days.length && turn.note) drawRow(scheduleRow("—", "Ghi chú chuyến đi", "", turn.note));
  await savePage();

  const url = URL.createObjectURL(pdfDocument(pages, canvas.width, canvas.height));
  const link = document.createElement("a");
  link.href = url;
  link.download = turn.plan ? `lich-trinh-${turn.destination || "du-lich"}.pdf` : `chuyen-di-${turn.id}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
