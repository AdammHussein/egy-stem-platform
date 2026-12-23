import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const student = { uid: "u1", name: "Mariam", nameAr: "مريم", nameEn: "Mariam", code: "EG26-0001", email: "m@example.com", whatsapp: "01000000001", courseIds: ["c1"] };
vi.mock("../../firebase/config", () => ({ db: {}, auth: {} }));
vi.mock("firebase/firestore", () => ({ collection: vi.fn(), deleteDoc: vi.fn(), doc: vi.fn(), limit: vi.fn(), orderBy: vi.fn(), query: vi.fn(), setDoc: vi.fn() }));
vi.mock("../../firebase/api", () => ({ errorMessage: vi.fn(), logSend: vi.fn(async () => {}), saveTemplate: vi.fn() }));
vi.mock("../../lib/records", () => ({ loadStudentRecords: async () => ({ list: [student] }) }));
let certificates = [];
vi.mock("../../lib/useFirestore", () => ({ useLive: (_, key) => ({ data: key === "a-all-sessions" ? [{ courseId: "c1", liveAt: Date.UTC(2099, 0, 9, 16) }] : key === "a-certificates" ? certificates : [], loading: false }) }));
vi.mock("../../lib/gradebook", () => ({ loadCourseBook: async () => ({}), bookRows: () => [{ uid: "u1", manual: { published: true }, score: { total: 231, max: 250, parts: {} } }] }));
vi.mock("../../lib/useNames", () => ({ useNames: () => ({}) }));
vi.mock("../teach/CommsTab", () => ({ AnnouncementForm: () => null, AnnouncementList: () => null }));
vi.mock("../../i18n/I18nProvider", () => ({ useI18n: () => ({ t: (k) => k, L: (x) => x?.ar || "", fmtDate: String }) }));

const { default: MessagesPage } = await import("./MessagesPage");
let root;
async function open(url) {
  const box = document.createElement("div");
  root = createRoot(box);
  await act(async () => root.render(<MemoryRouter initialEntries={[url]}><MessagesPage courses={[{ id: "c1", title: { ar: "أردوينو" } }]} /></MemoryRouter>));
  return box;
}
afterEach(() => act(() => root.unmount()));

test("the WhatsApp button beside a student opens WhatsApp templates, filled in", async () => {
  const box = await open("/admin/messages?to=u1&by=whatsapp");
  const link = new URL(box.querySelector('a[href^="https://wa.me/"]').href);
  expect(link.pathname).toBe("/201000000001");
  expect(link.searchParams.get("text")).toContain("EG26-0001");
  expect(link.searchParams.get("text")).toContain("أردوينو");
  expect(link.searchParams.get("text")).toContain("9 يناير 2099");
  expect(box.querySelectorAll("select")[0].options.length).toBeGreaterThanOrEqual(3);
});
test("switching between email and WhatsApp", async () => {
  const box = await open("/admin/messages");
  expect(box.querySelector("iframe")).toBeTruthy();
  const wa = [...box.querySelectorAll("button")].find((b) => b.textContent === "out.whatsapp");
  await act(async () => wa.click());
  expect(box.querySelector("iframe")).toBeNull();
  expect(box.querySelector('a[href^="https://wa.me/"]')).toBeTruthy();
});
test("once a course has its own certificates, a student without a complete one can't be sent the site's", async () => {
  const state = async (list) => {
    certificates = list;
    const box = await open("/admin/messages");
    const pick = box.querySelectorAll("select")[0];
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(pick, "final");
      pick.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    const row = box.querySelector("tbody tr");
    const out = [row.querySelector("input").disabled, row.textContent];
    await act(() => root.unmount());
    root = createRoot(document.createElement("div"));
    return out;
  };
  const file = { name: "x.pdf", size: 1, parts: 1 };
  expect((await state([]))[0]).toBe(false); // none uploaded: the site draws one
  const other = { id: "c1_u2", uid: "u2", courseId: "c1", imageUrl: "https://x/y.png", pdf: file };
  expect(await state([other])).toEqual([true, expect.stringContaining("cert.none")]);
  expect(await state([{ ...other, uid: "u1", pdf: undefined }])).toEqual([true, expect.stringContaining("cert.no.pdf")]);
  expect((await state([{ ...other, uid: "u1" }]))[0]).toBe(false);
  certificates = [];
});
