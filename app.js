"use strict";

const byId = (id) => document.getElementById(id);
const fieldNames = { title: "tiêu đề", description: "mô tả" };
const fields = { title: byId("title"), description: byId("description") };
const titleLimit = 100;
const pickerPageSize = 8;
const folderTagBatchSize = 96;
const folderDeferredBatchSize = 256;
const backupFormat = "soan-thong-tin-video";
const backupVersion = 1;
const storageKey = backupFormat + ":v2";
const legacyStorageKey = backupFormat + ":v1";
const trashKey = backupFormat + ":trash:v1";
const undoDuration = 5000;
const uncategorized = "Chưa phân loại";
const segmenter = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("vi", { granularity: "grapheme" })
  : null;
const numberFormat = new Intl.NumberFormat("vi");
const tagNamePattern = /^#[\p{L}\p{M}\p{Nd}_]+$/u;
const tagInTextPattern = /(?<![#\p{L}\p{M}\p{Nd}_])#[\p{L}\p{M}\p{Nd}_]+/gu;
const tagLinePattern = /^[^\S\n]*#[\p{L}\p{M}\p{Nd}_]+(?:[^\S\n]+#[\p{L}\p{M}\p{Nd}_]+)*[^\S\n]*$/u;

const picker = byId("picker");
const previewDialog = byId("preview-dialog");
const previewBody = byId("preview-body");
const previewPanel = previewBody.parentElement;
const copyDialog = byId("copy-dialog");
const pickerBody = picker.querySelector(".dialog-body");
const pickerStarred = byId("picker-starred");
const pickerFolderList = byId("picker-folder-list");
const tagDialog = byId("tag-dialog");
const tagName = byId("tag-name");
const tagCategory = byId("tag-category");
const categoryDialog = byId("category-dialog");
const categoryName = byId("category-name");
const folderDialog = byId("folder-dialog");
const maximizeFolder = byId("maximize-folder");
const toggleFolderAdd = byId("toggle-folder-add");
const editSelectedFolder = byId("edit-selected-folder");
const deleteSelectedFolder = byId("delete-selected-folder");
const editSelectedTag = byId("edit-selected-tag");
const deleteSelectedTag = byId("delete-selected-tag");
const duplicateDialog = byId("duplicate-dialog");
const importDialog = byId("import-dialog");
const backupFile = byId("backup-file");
const bulkForm = byId("bulk-form");
const bulkKeywords = byId("bulk-keywords");
const confirmDialog = byId("confirm-dialog");
const trashDialog = byId("trash-dialog");
const notice = byId("notice");
let noticeTimer;
let pendingUndo = null;
let undoStarChanges = [];
let detailTimer;
let trashReadError = false;
let trash = loadTrash();

const state = loadState();
const tagButtons = new Map();
const renderedValues = {};
const draftHashtagCache = {};
let descriptionLines = [];
let lastTitleCount = null;
let serializedLibrary = null;
let tagsByFolder = null;
let pickerMatches = null;
let addablePickerCount = null;
let folderTagList = null;
let folderRenderFrame = 0;
let pickerField = null;
let pickerPage = 1;
let pickerFolderId = "";
let pickerFolderPage = 1;
let pickerFolderPageSize = 0;
let editingTag = null;
let editingCategory = null;
let selectedFolderId = null;
let openFolderId = null;
let selectedTag = null;
let confirmAction = null;
let pendingImport = null;
let importReadId = 0;

function countCharacters(value) {
  let count = 0;
  for (const segment of segmenter ? segmenter.segment(value) : value) {
    count++;
  }
  return count;
}

function singleLine(value) {
  return value.replace(/\r\n|[\r\n\u2028\u2029]/g, " ");
}

function normalizeDescription(value) {
  return value.replace(/\r\n?/g, "\n");
}

function matchKey(value) {
  return value.normalize("NFC").toLowerCase().replaceAll("ς", "σ");
}

function message(id, value = "", tone = "success") {
  const node = byId(id);
  if (node.dataset.tone !== tone) node.dataset.tone = tone;
  if (node.textContent !== value) node.textContent = value;
}

function fieldMessage(field, value, tone) {
  message(field + "-status", value, tone);
}

function saveIndicator(text, tone = "") {
  const indicator = byId("save-indicator");
  const label = byId("save-text");
  if (indicator.dataset.tone === tone && label.textContent === text) return;
  indicator.dataset.tone = tone;
  indicator.title = tone === "error" ? text : "Đã lưu trên trình duyệt";
  byId("save-icon").setAttribute("href", tone === "error" ? "#i-alert" : "#i-cloud");
  label.textContent = text;
}

function emptyState() {
  return {
    draft: { title: "", description: "" },
    categories: [],
    tags: [],
  };
}

function loadState() {
  try {
    const saved = localStorage.getItem(storageKey) ?? localStorage.getItem(legacyStorageKey);
    if (saved === null) return emptyState();
    const source = JSON.parse(saved);
    if (!source || typeof source !== "object" || Array.isArray(source)) throw new TypeError();
    return normalizeState(source);
  } catch {
    saveIndicator("Không đọc được dữ liệu đã lưu", "error");
    return emptyState();
  }
}

function normalizeState(source) {
  const data = emptyState();
  const savedDraft = source.draft ?? getLegacyDraft(source);
  if (typeof savedDraft?.title === "string") {
    const title = singleLine(savedDraft.title);
    if (countCharacters(title) <= titleLimit) data.draft.title = title;
  }
  if (typeof savedDraft?.description === "string") {
    data.draft.description = normalizeDescription(savedDraft.description);
  }

  const categoryIds = new Set();
  const categoryNames = new Set([matchKey(uncategorized)]);
  for (const category of Array.isArray(source.categories) ? source.categories : []) {
    if (!isCategoryId(category?.id)) continue;
    if (typeof category.name !== "string") continue;
    const name = category.name.trim();
    const key = matchKey(name);
    if (!name || categoryIds.has(category.id) || categoryNames.has(key)) continue;
    data.categories.push({ id: category.id, name });
    categoryIds.add(category.id);
    categoryNames.add(key);
  }

  for (const tag of Array.isArray(source.tags) ? source.tags : []) {
    if (typeof tag?.name !== "string" || !tagNamePattern.test(tag.name)) continue;
    data.tags.push({
      name: tag.name,
      categoryId: categoryIds.has(tag.categoryId) ? tag.categoryId : "",
      starred: tag.starred === true,
      ...(!tag.categoryId && isCategoryId(tag.formerCategoryId) ? { formerCategoryId: tag.formerCategoryId } : {}),
    });
  }
  return data;
}

function getLegacyDraft(source) {
  if (!source.drafts || typeof source.drafts !== "object") return null;
  const selected = source.drafts[source.language];
  const hasText = (draft) => (typeof draft?.title === "string" && draft.title.length > 0)
    || (typeof draft?.description === "string" && draft.description.length > 0);
  return hasText(selected) ? selected : Object.values(source.drafts).find(hasText);
}

function saveState(draftOnly = false) {
  if (!draftOnly) serializedLibrary = null;
  try {
    serializedLibrary ??= JSON.stringify({ categories: state.categories, tags: state.tags }).slice(1, -1);
    localStorage.setItem(storageKey, '{"draft":' + JSON.stringify(state.draft) + "," + serializedLibrary + "}");
    saveIndicator("Đã lưu");
    return true;
  } catch {
    saveIndicator("Không lưu được. Bạn có thể xuất dữ liệu.", "error");
    return false;
  }
}

function exportBackup() {
  let url;
  try {
    const content = JSON.stringify({ format: backupFormat, version: backupVersion, data: state }, null, 2);
    url = URL.createObjectURL(new Blob([content], { type: "application/json;charset=utf-8" }));
    const link = newElement("a");
    link.href = url;
    link.download = backupFormat + ".json";
    document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
    }
    message("backup-status", "Đã bắt đầu tải tệp JSON.");
  } catch {
    message("backup-status", "Không thể tải tệp dữ liệu. Hãy thử xuất lại.", "error");
  } finally {
    if (url) window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function readBackup(text) {
  const backup = JSON.parse(text.replace(/^\uFEFF/, ""));
  if (backup?.format !== backupFormat || backup.version !== backupVersion) throw new TypeError();
  const source = backup.data;
  if (typeof source?.draft?.title !== "string" || typeof source.draft.description !== "string"
      || !Array.isArray(source.categories) || !Array.isArray(source.tags)) throw new TypeError();

  const data = normalizeState(source);
  if (data.draft.title !== source.draft.title
      || data.categories.length !== source.categories.length
      || data.tags.length !== source.tags.length
      || source.categories.some((category, index) => data.categories[index].name !== category.name)
      || source.tags.some((tag, index) => data.tags[index].categoryId !== tag.categoryId
        || data.tags[index].starred !== tag.starred)) {
    throw new TypeError();
  }
  return data;
}

async function previewBackup() {
  const file = backupFile.files[0];
  if (!file) return;
  backupFile.value = "";
  const readId = ++importReadId;
  let text;
  try {
    text = await file.text();
  } catch {
    if (readId === importReadId) message("backup-status", "Không đọc được tệp đã chọn.", "error");
    return;
  }
  if (readId !== importReadId) return;

  try {
    pendingImport = readBackup(text);
  } catch {
    pendingImport = null;
    message("backup-status", "Tệp JSON không đúng định dạng dữ liệu của ứng dụng.", "error");
    return;
  }

  const { draft, categories, tags } = pendingImport;
  byId("import-file-name").textContent = file.name;
  byId("import-draft-count").textContent = "Tiêu đề " + numberFormat.format(countCharacters(draft.title))
    + " ký tự · Mô tả " + numberFormat.format(countCharacters(draft.description)) + " ký tự";
  byId("import-library-count").textContent = numberFormat.format(categories.length) + " thư mục · "
    + numberFormat.format(tags.length) + " hashtag · "
    + numberFormat.format(tags.filter((tag) => tag.starred).length) + " thẻ có sao";
  message("backup-status");
  importDialog.showModal();
}

function importBackup(event) {
  event.preventDefault();
  if (!pendingImport) return;
  dismissNotice();
  Object.assign(state, pendingImport);
  pendingImport = null;
  const saved = saveState();
  selectedFolderId = null;
  renderField("title");
  renderField("description");
  updateCollections();
  fieldMessage("title");
  fieldMessage("description");
  message("library-status");
  importDialog.close();
  message("backup-status", saved ? "Đã nhập dữ liệu từ tệp JSON."
    : "Đã nhập dữ liệu vào phiên đang mở. Trình duyệt chưa lưu được dữ liệu.", saved ? "success" : "error");
}

function previewFragment(value) {
  const preview = document.createDocumentFragment();
  let end = 0;
  for (const tag of value.matchAll(tagInTextPattern)) {
    if (tag.index > end) preview.append(value.slice(end, tag.index));
    const mark = document.createElement("mark");
    mark.textContent = tag[0];
    preview.append(mark);
    end = tag.index + tag[0].length;
  }
  if (end < value.length) preview.append(value.slice(end));
  return preview;
}

function renderDescriptionPreview(node, value) {
  // Textarea line endings are LF, a boundary for graphemes and hashtags.
  const texts = value.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const previous = descriptionLines;
  let start = 0;
  let oldEnd = previous.length;
  let newEnd = texts.length;
  while (start < oldEnd && start < newEnd && previous[start].text === texts[start]) start++;
  while (oldEnd > start && newEnd > start && previous[oldEnd - 1].text === texts[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }

  const next = previous.slice(0, start);
  const fragment = document.createDocumentFragment();
  for (let index = start; index < newEnd; index++) {
    const text = texts[index];
    const line = previewFragment(text);
    next.push({ text, count: countCharacters(text), nodes: [...line.childNodes] });
    fragment.append(line);
  }
  const anchor = previous[oldEnd]?.nodes[0] ?? null;
  if (previous.length === 0) node.replaceChildren();
  for (let index = start; index < oldEnd; index++) {
    for (const child of previous[index].nodes) child.remove();
  }
  node.insertBefore(fragment, anchor);
  descriptionLines = next.concat(previous.slice(oldEnd));
  return descriptionLines.reduce((total, line) => total + line.count, 0);
}

function renderPreview(field, value) {
  const node = byId("preview-" + field);
  node.classList.toggle("is-empty", !value);
  if (!value) {
    if (field === "description") descriptionLines = [];
    node.textContent = field === "title" ? "Tiêu đề video của bạn" : "Nội dung mô tả sẽ hiển thị tại đây.";
    return 0;
  }
  if (field === "description") return renderDescriptionPreview(node, value);
  node.replaceChildren(previewFragment(value));
  return countTitle(value);
}

function countTitle(value) {
  if (lastTitleCount?.value !== value) lastTitleCount = { value, count: countCharacters(value) };
  return lastTitleCount.count;
}

function renderField(field) {
  const value = state.draft[field];
  if (fields[field].value !== value) fields[field].value = value;
  if (renderedValues[field] === value) return;
  renderedValues[field] = value;
  const count = renderPreview(field, value);
  const counter = byId(field + "-count");
  if (field === "title") {
    counter.textContent = count + " / " + titleLimit;
    counter.style.setProperty("--progress", (count / titleLimit) + "turn");
    counter.dataset.limit = String(count === titleLimit);
    counter.title = count === titleLimit ? "Đã đạt giới hạn tiêu đề" : "";
  } else {
    counter.textContent = numberFormat.format(count) + " ký tự";
  }
}

function getSelection(input) {
  return [input.selectionStart, input.selectionEnd, input.selectionDirection];
}

function setDraft(field, value) {
  if (pendingUndo?.type === field && value) dismissNotice();
  if (state.draft[field] !== value) {
    state.draft[field] = value;
    saveState(true);
  }
  renderField(field);
}

function titleError(value) {
  const extra = countTitle(value) - titleLimit;
  return extra > 0
    ? "Tiêu đề vượt " + numberFormat.format(extra) + " ký tự. Giới hạn là " + titleLimit + " ký tự."
    : "";
}

function snapshot(field) {
  const input = fields[field];
  const [start, end, direction] = getSelection(input);
  return { value: input.value, start, end, direction };
}

function focusSelection(field, start, end = start, direction = "none") {
  if (document.querySelector("dialog[open]")) return;
  const input = fields[field];
  input.focus({ preventScroll: true });
  input.setSelectionRange(start, end, direction);
}

function insertPastedText(field, target, text) {
  const { value, start, end, direction } = target;
  if (state.draft[field] !== value) {
    fieldMessage(field, "Ô đã thay đổi. Hãy thử dán lại.", "error");
    return;
  }
  const inserted = field === "title" ? singleLine(text) : normalizeDescription(text);
  const next = value.slice(0, start) + inserted + value.slice(end);
  const error = field === "title" ? titleError(next) : "";
  if (error) {
    focusSelection(field, start, end, direction);
    fieldMessage(field, error, "error");
    return;
  }
  setDraft(field, next);
  const caret = start + inserted.length;
  focusSelection(field, caret);
  fieldMessage(field, "Đã dán vào ô " + fieldNames[field] + ".");
}

async function pasteFromClipboard(field) {
  const target = snapshot(field);
  let text;
  try {
    text = await navigator.clipboard.readText();
  } catch {
    focusSelection(field, target.start, target.end, target.direction);
    fieldMessage(field, "Clipboard bị chặn. Dùng Ctrl+V, ⌘V hoặc menu Dán.", "error");
    return;
  }
  if (text === "") {
    focusSelection(field, target.start, target.end, target.direction);
    fieldMessage(field, "Clipboard không có văn bản để dán.", "neutral");
    return;
  }
  insertPastedText(field, target, text);
}

async function copyToClipboard(field) {
  const value = fields[field].value;
  if (!value) {
    fieldMessage(field, "Chưa có " + fieldNames[field] + " để sao chép.", "neutral");
    focusSelection(field, 0);
    return;
  }
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const length = fields[field].value.length;
    focusSelection(field, 0, length);
    fieldMessage(field, "Không sao chép được. Dùng Ctrl+C, ⌘C hoặc menu Sao chép.", "error");
    return;
  }
  fieldMessage(field, "Đã sao chép " + fieldNames[field] + ".");
}

function clearField(field) {
  const input = fields[field];
  if (!input.value) {
    focusSelection(field, 0);
    return;
  }
  const entry = { type: field, ...snapshot(field) };
  if (!moveToTrash(entry, { draft: { ...state.draft, [field]: "" } }, "Đã xóa " + fieldNames[field] + ".")) return;
  if (!window.matchMedia("(pointer: coarse)").matches) focusSelection(field, 0);
}

async function copyDraft() {
  const { title, description } = state.draft;
  const text = [title, description].filter(Boolean).join("\n\n");
  if (!text) {
    showNotice("Nhập tiêu đề hoặc mô tả để sao chép.");
    fields.title.focus();
  } else {
    try {
      await navigator.clipboard.writeText(text);
      showNotice("Đã sao chép bản nháp.");
    } catch {
      byId("copy-text").value = text;
      copyDialog.showModal();
      byId("copy-text").select();
      return;
    }
  }
}

function listenToField(field, input) {
  let composing = false;
  let beforeEdit = null;
  input.addEventListener("keydown", (event) => {
    if (pendingUndo?.type !== field || composing || event.isComposing || input.value) return;
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "z") {
      event.preventDefault();
      restoreEntry(pendingUndo, true);
    }
  });

  function commit() {
    const value = input.value;
    const error = field === "title" ? titleError(value) : "";
    if (error) {
      renderField(field);
      const end = input.value.length;
      input.setSelectionRange(...(beforeEdit ?? [end, end, "none"]));
      fieldMessage(field, error, "error");
      return;
    }
    setDraft(field, value);
    fieldMessage(field);
  }

  input.addEventListener("beforeinput", () => {
    if (!composing) beforeEdit = getSelection(input);
  });
  input.addEventListener("compositionstart", () => {
    beforeEdit = getSelection(input);
    composing = true;
  });
  input.addEventListener("compositionend", () => {
    composing = false;
    commit();
  });
  input.addEventListener("input", (event) => {
    if (!composing && !event.isComposing) commit();
  });
  if (field === "title") {
    input.addEventListener("paste", (event) => {
      if (!event.clipboardData) return;
      event.preventDefault();
      const text = event.clipboardData.getData("text/plain");
      if (text !== "") insertPastedText(field, snapshot(field), text);
    });
  }
}

function newElement(type, className, content) {
  const node = document.createElement(type);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function iconButton(icon, label, action, className = "") {
  const button = newElement("button", ("icon-button " + className).trim());
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.title = label;
  button.append(makeIcon(icon));
  button.addEventListener("click", action);
  return button;
}

function makeIcon(icon) {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(namespace, "use");
  use.setAttribute("href", "#i-" + icon);
  svg.append(use);
  return svg;
}

function collection(id, entries, emptyText, makeItem) {
  const container = byId(id);
  if (!entries.length) {
    container.replaceChildren(newElement("p", "empty", emptyText));
    return;
  }
  const list = document.createElement("ul");
  for (const entry of entries) list.append(makeItem(entry));
  container.replaceChildren(list);
}

function getCategoryName(id) {
  return state.categories.find((category) => category.id === id)?.name ?? uncategorized;
}

function tagsInFolder(id) {
  if (!tagsByFolder) {
    tagsByFolder = new Map();
    for (const tag of state.tags) {
      const tags = tagsByFolder.get(tag.categoryId);
      if (tags) tags.push(tag);
      else tagsByFolder.set(tag.categoryId, [tag]);
    }
  }
  return tagsByFolder.get(id) ?? [];
}

function orderedTags(id) {
  const starred = [];
  const others = [];
  for (const tag of tagsInFolder(id)) (tag.starred ? starred : others).push(tag);
  return starred.concat(others);
}

function draftHashtags(field) {
  const value = state.draft[field];
  const cached = draftHashtagCache[field];
  if (cached?.value === value) return cached.tags;
  const tags = new Set();
  for (const [name] of value.matchAll(tagInTextPattern)) tags.add(matchKey(name));
  draftHashtagCache[field] = { value, tags };
  return tags;
}

function setStar(button, tag) {
  const label = (tag.starred ? "Bỏ sao " : "Đánh dấu sao ") + tag.name;
  button.setAttribute("aria-pressed", String(tag.starred));
  button.setAttribute("aria-label", label);
  button.title = label;
}

function starButton(tag) {
  const button = iconButton("star", "", () => {
    tag.starred = !tag.starred;
    saveState();
    if (pickerStarred.getAttribute("aria-pressed") !== "true") {
      setStar(button, tag);
      button.focus({ preventScroll: true });
      return;
    }
    pickerMatches = null;
    renderPicker();
    const replacement = [...byId("picker-list").querySelectorAll("[data-star]")]
      .find((item) => item.dataset.star === tag.name);
    (replacement ?? pickerStarred).focus({ preventScroll: true });
  });
  button.dataset.star = tag.name;
  setStar(button, tag);
  return button;
}

function filteredTags() {
  if (!pickerFolderId) return [];
  const starredOnly = pickerStarred.getAttribute("aria-pressed") === "true";
  if (pickerMatches?.folderId === pickerFolderId && pickerMatches.starredOnly === starredOnly) {
    return pickerMatches.tags;
  }
  const seen = new Set();
  const tags = [];
  for (const tag of tagsInFolder(pickerFolderId)) {
    if (starredOnly && !tag.starred) continue;
    const key = matchKey(tag.name);
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }
  pickerMatches = { folderId: pickerFolderId, starredOnly, tags };
  return tags;
}

function countAddableTags(matches, existing) {
  if (addablePickerCount?.matches === matches && addablePickerCount.existing === existing) return addablePickerCount.count;
  let count = 0;
  for (const tag of matches) if (!existing.has(matchKey(tag.name))) count++;
  addablePickerCount = { matches, existing, count };
  return count;
}

function pickerEmptyText() {
  if (!pickerFolderId) {
    return state.categories.length ? "Chọn thư mục để xem hashtag." : "Tạo thư mục để thêm từ khóa.";
  }
  return pickerStarred.getAttribute("aria-pressed") === "true"
    ? "Thư mục này chưa có hashtag đã đánh dấu sao."
    : "Thư mục này chưa có hashtag.";
}

function renderPickerPager(id, page, pages, label = "Trang") {
  const previous = byId(id + "-prev");
  const next = byId(id + "-next");
  const focused = document.activeElement;
  byId(id + "-pagination").hidden = pages === 1;
  previous.disabled = page === 1;
  next.disabled = page === pages;
  byId(id + "-page").textContent = label + " " + numberFormat.format(page) + " / " + numberFormat.format(pages);
  if (pages > 1) {
    if (focused === previous && previous.disabled) next.focus({ preventScroll: true });
    if (focused === next && next.disabled) previous.focus({ preventScroll: true });
  }
}

function pageOfTags(matches) {
  const pages = Math.max(1, Math.ceil(matches.length / pickerPageSize));
  pickerPage = Math.max(1, Math.min(pickerPage, pages));
  renderPickerPager("picker", pickerPage, pages);
  const start = (pickerPage - 1) * pickerPageSize;
  return matches.slice(start, start + pickerPageSize);
}

function measurePickerFolderPage() {
  const columns = Number(getComputedStyle(picker).getPropertyValue("--picker-columns")) || 8;
  return columns * 2;
}

function updatePickerFolderSelection() {
  const buttons = [...pickerFolderList.querySelectorAll("button")];
  for (const button of buttons) {
    button.setAttribute("aria-pressed", String(button.dataset.pickerFolder === pickerFolderId));
  }
  const current = byId("picker-current-folder");
  current.hidden = !pickerFolderId || buttons.some((button) => button.dataset.pickerFolder === pickerFolderId);
  current.textContent = current.hidden ? "" : "Đang chọn thư mục “" + getCategoryName(pickerFolderId) + "”.";
}

function renderPickerFolders() {
  const scrollTop = pickerBody.scrollTop;
  const pages = Math.max(1, Math.ceil(state.categories.length / pickerFolderPageSize));
  pickerFolderPage = Math.max(1, Math.min(pickerFolderPage, pages));
  const start = (pickerFolderPage - 1) * pickerFolderPageSize;
  const folders = state.categories.slice(start, start + pickerFolderPageSize);
  const focusedId = document.activeElement?.dataset.pickerFolder;
  const buttons = folders.map((folder) => {
    const button = newElement("button", "button picker-folder-button");
    button.type = "button";
    button.dataset.pickerFolder = folder.id;
    button.append(makeIcon("folder"), newElement("span", "", folder.name));
    button.addEventListener("click", () => {
      if (pickerFolderId === folder.id) return;
      pickerFolderId = folder.id;
      pickerPage = 1;
      updatePickerFolderSelection();
      message("picker-status");
      renderPicker();
    });
    return button;
  });
  pickerFolderList.replaceChildren(...buttons);
  updatePickerFolderSelection();
  renderPickerPager("picker-folder", pickerFolderPage, pages, "Trang thư mục");
  if (focusedId) {
    const button = buttons.find((entry) => entry.dataset.pickerFolder === focusedId) ?? buttons[0];
    button?.focus({ preventScroll: true });
  }
  pickerBody.scrollTop = scrollTop;
}

function renderPicker() {
  if (!picker.open) return;
  const emptyLibrary = state.categories.length === 0;
  byId("picker-create").hidden = !emptyLibrary;
  byId("add-all").hidden = emptyLibrary;
  picker.querySelector(".picker-folder-browser").hidden = emptyLibrary;
  picker.querySelector(".picker-toolbar").hidden = emptyLibrary;
  const scrollTop = pickerBody.scrollTop;
  const focused = document.activeElement;
  const matches = filteredTags();
  pickerStarred.disabled = !pickerFolderId;
  const existing = draftHashtags(pickerField);
  const count = countAddableTags(matches, existing);
  const addAll = byId("add-all");
  addAll.disabled = count === 0;
  addAll.textContent = "Thêm toàn bộ (" + numberFormat.format(count) + ")";
  collection("picker-list", pageOfTags(matches), pickerEmptyText(), (tag) => {
    const added = existing.has(matchKey(tag.name));
    const item = newElement("li", "collection-item");
    const name = newElement("button", "picker-tag");
    name.type = "button";
    name.disabled = added;
    name.append(newElement("span", "item-name", tag.name));
    if (added) {
      name.setAttribute("aria-label", tag.name + " · Đã chèn");
      name.title = "Đã chèn";
      name.prepend(makeIcon("check"));
    }
    name.addEventListener("click", () => addTags([tag], tag));
    item.append(name);
    item.append(starButton(tag));
    return item;
  });
  if (focused === addAll && addAll.disabled) pickerStarred.focus({ preventScroll: true });
  pickerBody.scrollTop = scrollTop;
}

function openPicker(field) {
  pickerField = field;
  pickerPage = 1;
  pickerFolderId = "";
  pickerFolderPage = 1;
  byId("picker-heading").textContent = "Chèn vào " + fieldNames[field];
  pickerStarred.setAttribute("aria-pressed", "false");
  message("picker-status");
  picker.showModal();
  pickerBody.scrollTop = 0;
  renderPicker();
  pickerFolderPageSize = measurePickerFolderPage();
  renderPickerFolders();
  (pickerFolderList.querySelector("button") ?? picker.querySelector("[data-close]")).focus({ preventScroll: true });
}

function appendTags(value, names, field) {
  if (!value) return names.join(" ");
  const lastLine = value.slice(value.lastIndexOf("\n") + 1);
  const groupOnLastLine = tagLinePattern.test(lastLine);
  const needsLine = field === "description" && !groupOnLastLine && lastLine.trim() !== "";
  const separator = needsLine ? "\n" : /\s$/u.test(value) ? "" : " ";
  return value + separator + names.join(" ");
}

function addTags(tags, singleTag = null) {
  const field = pickerField;
  const value = state.draft[field];
  const existing = draftHashtags(field);
  const names = tags.filter((tag) => !existing.has(matchKey(tag.name))).map((tag) => tag.name);
  if (!names.length) return;
  const next = appendTags(value, names, field);
  const error = field === "title" ? titleError(next) : "";
  if (error) {
    message("picker-status", error + (singleTag ? "" : " Hãy chọn từng thẻ."), "error");
    return;
  }
  setDraft(field, next);
  const feedback = "Đã chèn " + numberFormat.format(names.length) + " hashtag.";
  message("picker-status", feedback);
  fieldMessage(field, feedback);
  renderPicker();
  if (singleTag) {
    for (const star of byId("picker-list").querySelectorAll("[data-star]")) {
      if (star.dataset.star === singleTag.name) star.focus({ preventScroll: true });
    }
  }
}

function categoryTitle(value, original = null) {
  const name = value.trim();
  if (!name) return { error: "Nhập tên thư mục." };
  const key = matchKey(name);
  if (key === matchKey(uncategorized) || state.categories.some(
    (category) => category !== original && matchKey(category.name) === key,
  )) {
    return { error: "Tên thư mục đã tồn tại." };
  }
  return { name };
}

function createCategory(name) {
  const uniqueId = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  const category = { id: "c-" + uniqueId, name };
  state.categories.push(category);
  return category;
}

function showFormError(input, id, error) {
  input.setAttribute("aria-invalid", "true");
  message(id, error, "error");
  input.focus();
}

function clearFormError(id, ...inputs) {
  message(id);
  for (const input of inputs) input.removeAttribute("aria-invalid");
}

function openTagEditor(tag) {
  editingTag = tag;
  tagName.value = tag.name;
  const options = state.categories.map((category) => new Option(category.name, category.id));
  tagCategory.replaceChildren(new Option(uncategorized, ""), ...options);
  tagCategory.value = tag.categoryId;
  clearFormError("tag-error", tagName);
  tagDialog.showModal();
}

function withHash(value) {
  return value.startsWith("#") ? value : "#" + value;
}

function saveTag(event) {
  event.preventDefault();
  clearFormError("tag-error", tagName);
  const name = withHash(tagName.value.trim());
  if (name === "#") {
    showFormError(tagName, "tag-error", "Nhập tên hashtag.");
    return;
  }
  if (!tagNamePattern.test(name)) {
    showFormError(tagName, "tag-error", "Hashtag chỉ gồm chữ, dấu kết hợp, chữ số và dấu gạch dưới. Bỏ khoảng trắng bên trong.");
    return;
  }
  const categoryId = tagCategory.value;
  const key = matchKey(name);
  const movedOrRenamed = categoryId !== editingTag.categoryId || key !== matchKey(editingTag.name);
  if (movedOrRenamed && tagsInFolder(categoryId).some((tag) => matchKey(tag.name) === key)) {
    showFormError(tagName, "tag-error", "Hashtag này đã có trong thư mục.");
    return;
  }

  Object.assign(editingTag, { name, categoryId });
  if (categoryId) delete editingTag.formerCategoryId;
  tagDialog.close();
  saveState();
  updateCollections();
  focusTagSelection();
  message("folder-status", "Đã cập nhật " + name + ".");
}

function deleteTag(tag) {
  if (!tag || !removeTags(new Set([tag]))) return;
  focusTagSelection();
}

function renderLibrary() {
  byId("library-count").textContent = numberFormat.format(state.categories.length) + " thư mục · "
    + numberFormat.format(state.tags.length) + " hashtag";
  editSelectedFolder.hidden = deleteSelectedFolder.hidden = !state.categories.length;
  byId("delete-all-tags").hidden = state.tags.length === 0;
  byId("delete-all-categories").hidden = state.categories.length === 0;
  const folders = [...state.categories];
  if (tagsInFolder("").length) folders.push({ id: "", name: uncategorized });
  collection("library-list", folders, "Tạo thư mục để lưu và sử dụng lại các hashtag của bạn.", (folder) => {
    const item = newElement("li", "folder-tile");
    const button = newElement("button", "folder-button");
    button.type = "button";
    button.dataset.folder = folder.id;
    button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("click", () => openFolder(folder.id));
    const icon = newElement("span", "section-icon folder-icon");
    icon.append(makeIcon("folder"));
    const details = newElement("span");
    details.append(
      newElement("span", "item-name", folder.name),
      newElement("span", "item-category", numberFormat.format(tagsInFolder(folder.id).length) + " hashtag"),
    );
    button.append(icon, details);
    item.append(button);
    return item;
  });
  if (!folders.length) {
    const art = makeIcon("library");
    art.setAttribute("class", "folder-art");
    byId("library-list").firstElementChild.prepend(art, newElement("strong", "", "Chưa có thư mục nào"));
  }
  selectFolder(folders.some((folder) => folder.id === selectedFolderId) ? selectedFolderId : null);
}

function selectFolder(id) {
  selectedFolderId = id;
  for (const button of byId("library-list").querySelectorAll("[data-folder]")) {
    button.setAttribute("aria-pressed", String(button.dataset.folder === id));
  }
  editSelectedFolder.disabled = !id;
  deleteSelectedFolder.disabled = !id;
}

function selectTag(tag) {
  const previous = tagButtons.get(selectedTag);
  if (previous && selectedTag !== tag) previous.setAttribute("aria-pressed", "false");
  selectedTag = tag;
  tagButtons.get(tag)?.setAttribute("aria-pressed", "true");
  editSelectedTag.disabled = !tag;
  deleteSelectedTag.disabled = !tag;
}

function openCategoryEditor(category = null) {
  editingCategory = category;
  byId("category-heading").textContent = category ? "Đổi tên thư mục" : "Tạo thư mục";
  byId("save-category").textContent = category ? "Lưu tên" : "Tạo thư mục";
  categoryName.value = category?.name ?? "";
  clearFormError("category-error", categoryName);
  categoryDialog.showModal();
}

function saveCategory(event) {
  event.preventDefault();
  clearFormError("category-error", categoryName);
  const result = categoryTitle(categoryName.value, editingCategory);
  if (result.error) {
    showFormError(categoryName, "category-error", result.error);
    return;
  }
  const created = editingCategory ? null : createCategory(result.name);
  if (editingCategory) editingCategory.name = result.name;
  categoryDialog.close();
  if (created && picker.open) {
    pickerFolderId = created.id;
    renderPickerFolders();
  }
  saveState();
  updateCollections();
  message("library-status", (created ? "Đã tạo thư mục “" : "Đã đổi tên thành “") + result.name + "”.");
  if (created) {
    openFolder(created.id, true);
  } else {
    focusFolderTile(editingCategory.id);
  }
}

function focusFolderTile(id) {
  const button = [...byId("library-list").querySelectorAll("[data-folder]")]
    .find((item) => item.dataset.folder === id);
  (button ?? byId("create-category")).focus({ preventScroll: true });
}

function focusTagSelection() {
  const tagButton = tagButtons.get(selectedTag);
  (tagButton ?? (toggleFolderAdd.hidden ? maximizeFolder : toggleFolderAdd)).focus({ preventScroll: true });
}

function setFolderMaximized(maximized) {
  folderDialog.dataset.maximized = String(maximized);
  const label = maximized ? "Khôi phục kích thước cửa sổ" : "Phóng to cửa sổ";
  maximizeFolder.setAttribute("aria-label", label);
  maximizeFolder.title = label;
  maximizeFolder.querySelector("use").setAttribute("href", maximized ? "#i-restore" : "#i-maximize");
}

function showBulkForm(visible) {
  bulkForm.hidden = !visible;
  toggleFolderAdd.setAttribute("aria-expanded", String(visible));
  if (visible) bulkKeywords.focus();
}

function openFolder(id, adding = false) {
  resetFolderRows();
  selectFolder(id);
  openFolderId = id;
  selectedTag = null;
  setFolderMaximized(false);
  bulkKeywords.value = "";
  clearFormError("folder-status", bulkKeywords);
  showBulkForm(false);
  toggleFolderAdd.hidden = !id;
  renderFolder();
  folderDialog.showModal();
  if (adding) {
    showBulkForm(true);
  } else {
    byId("folder-heading").focus({ preventScroll: true });
  }
}

function resetFolderRows() {
  cancelAnimationFrame(folderRenderFrame);
  folderRenderFrame = 0;
  folderTagList = null;
  tagButtons.clear();
  byId("folder-tags").replaceChildren();
}

function createFolderTag(tag) {
  const item = newElement("li", "tag-tile");
  const button = newElement("button", "tag-button");
  button.type = "button";
  button.dataset.tag = tag.name;
  button.setAttribute("aria-pressed", String(tag === selectedTag));
  button.append(newElement("span", "item-name", tag.name));
  button.addEventListener("click", () => selectTag(tag));
  tagButtons.set(tag, button);
  item.append(button);
  return item;
}

function renderFolder() {
  cancelAnimationFrame(folderRenderFrame);
  folderRenderFrame = 0;
  const tags = orderedTags(openFolderId);
  byId("folder-heading").textContent = getCategoryName(openFolderId);
  byId("folder-count").textContent = numberFormat.format(tags.length) + " hashtag";
  if (!tags.length) {
    resetFolderRows();
    byId("folder-tags").append(newElement("p", "empty", "Thư mục chưa có hashtag."));
    selectTag(null);
    return;
  }
  if (!folderTagList) {
    folderTagList = document.createElement("ul");
    byId("folder-tags").replaceChildren(folderTagList);
  }

  // Keep materialized rows in place when a tag is renamed, moved or removed.
  const list = folderTagList;
  let rendered = Math.min(tags.length, Math.max(folderTagBatchSize, tagButtons.size));
  const kept = new Set(tags.slice(0, rendered));
  for (const [tag, button] of tagButtons) {
    if (kept.has(tag)) continue;
    button.parentElement.remove();
    tagButtons.delete(tag);
  }
  let cursor = list.firstElementChild;
  const tail = document.createDocumentFragment();
  for (let index = 0; index < rendered; index++) {
    const tag = tags[index];
    const button = tagButtons.get(tag);
    if (button && button.dataset.tag !== tag.name) {
      button.dataset.tag = tag.name;
      button.firstElementChild.textContent = tag.name;
    }
    const item = button?.parentElement ?? createFolderTag(tag);
    if (item === cursor) cursor = cursor.nextElementSibling;
    else if (cursor) list.insertBefore(item, cursor);
    else tail.append(item);
  }
  list.append(tail);
  selectTag(tags.includes(selectedTag) ? selectedTag : null);

  function appendBatch() {
    if (!folderDialog.open || folderTagList !== list) return;
    const end = Math.min(tags.length, rendered + folderDeferredBatchSize);
    const fragment = document.createDocumentFragment();
    for (; rendered < end; rendered++) fragment.append(createFolderTag(tags[rendered]));
    list.append(fragment);
    folderRenderFrame = rendered < tags.length ? requestAnimationFrame(appendBatch) : 0;
  }
  if (rendered < tags.length) folderRenderFrame = requestAnimationFrame(appendBatch);
}

function saveBulkTags(event) {
  event.preventDefault();
  clearFormError("folder-status", bulkKeywords);
  const value = bulkKeywords.value.trim();
  if (!value) {
    showFormError(bulkKeywords, "folder-status", "Nhập từ khóa để thêm vào thư mục.");
    return;
  }
  const invalid = [];
  let added = 0;
  for (const word of value.split(/\s+/u)) {
    const name = withHash(word);
    if (!tagNamePattern.test(name)) {
      invalid.push(word);
      continue;
    }
    state.tags.push({ name, categoryId: openFolderId, starred: false });
    added++;
  }
  if (added) {
    saveState();
    updateCollections();
  }
  bulkKeywords.value = invalid.join("\n");
  const report = ["Đã thêm " + numberFormat.format(added) + " hashtag."];
  if (invalid.length) {
    report.push(numberFormat.format(invalid.length) + " từ khóa không hợp lệ còn trong ô nhập.");
    showFormError(bulkKeywords, "folder-status", report.join(" "));
  } else {
    message("folder-status", report.join(" "), added ? "success" : "neutral");
    bulkKeywords.focus({ preventScroll: true });
  }
}

function dismissNotice() {
  clearTimeout(noticeTimer);
  pendingUndo = null;
  undoStarChanges = [];
  notice.hidden = true;
  byId("notice-text").textContent = "";
}

function positionNotice() {
  notice.classList.remove("above-controls");
  if (notice.hidden || folderDialog.open) return;
  const box = notice.getBoundingClientRect();
  const controls = document.querySelectorAll(".field-actions, .library .button-row, #library-list > ul");
  for (const group of controls) {
    const rect = group.getBoundingClientRect();
    if (rect.top < box.bottom && rect.bottom > box.top && rect.left < box.right && rect.right > box.left) {
      notice.classList.add("above-controls");
      break;
    }
  }
}

function showNotice(text, entry = null) {
  dismissNotice();
  // Native modal dialogs make the rest of the page inert, including undo buttons.
  const host = folderDialog.open ? folderDialog : document.body;
  if (notice.parentElement !== host) host.append(notice);
  pendingUndo = entry;
  byId("undo-delete").hidden = !entry;
  notice.hidden = false;
  byId("notice-text").textContent = text;
  positionNotice();
  noticeTimer = setTimeout(dismissNotice, entry ? undoDuration : 2800);
}

function deletionDetail(id, text) {
  clearTimeout(detailTimer);
  message(id, text);
  detailTimer = setTimeout(() => {
    if (byId(id).textContent === text) message(id);
  }, undoDuration);
}

function isCategoryId(value) {
  return typeof value === "string" && /^c-[\w-]+$/.test(value);
}

function isDraftEntry(entry) {
  return entry.type === "title" || entry.type === "description";
}

function validTrashEntry(entry) {
  if (!entry || !Number.isSafeInteger(entry.time) || entry.time < 0 || entry.time > 8.64e15) return false;
  if (isDraftEntry(entry)) {
    return typeof entry.value === "string" && entry.value.length > 0 &&
      (entry.type !== "title" || (singleLine(entry.value) === entry.value && countCharacters(entry.value) <= titleLimit));
  }
  if (!Array.isArray(entry.items) || !entry.items.length) return false;
  return entry.items.every((item) => {
    if (!Number.isSafeInteger(item?.index) || item.index < 0 || typeof item.name !== "string") return false;
    if (entry.type === "folders") return isCategoryId(item.id) && item.name.trim();
    return entry.type === "tags" && tagNamePattern.test(item.name) && typeof item.starred === "boolean" &&
      (item.categoryId === "" || isCategoryId(item.categoryId)) &&
      (item.formerCategoryId === undefined || isCategoryId(item.formerCategoryId));
  });
}

function loadTrash() {
  try {
    const items = JSON.parse(localStorage.getItem(trashKey) ?? "[]");
    if (!Array.isArray(items) || !items.every(validTrashEntry)) throw new TypeError();
    return items;
  } catch {
    trashReadError = true;
    return [];
  }
}

function updateTrashCount() {
  const badge = byId("trash-badge");
  badge.hidden = trash.length === 0;
  badge.textContent = trash.length > 99 ? "99+" : String(trash.length);
  const count = numberFormat.format(trash.length) + " mục";
  byId("open-trash").setAttribute("aria-label", "Thùng rác, " + count);
  byId("trash-count").textContent = count;
  byId("empty-trash").hidden = !trash.length;
}

function trashError(text) {
  if (trashDialog.open) message("trash-status", text, "error");
  else showNotice(text);
}

// Keep deleted text out of exports and out of the per-keystroke save path.
// Commit both writes before changing the visible draft or library.
function commitTrash(nextTrash, changes = null) {
  if (trashReadError) {
    trashError("Không đọc được Thùng rác. Dữ liệu vẫn được giữ nguyên.");
    return false;
  }
  try {
    const previous = localStorage.getItem(trashKey);
    localStorage.setItem(trashKey, JSON.stringify(nextTrash));
    if (changes) {
      try {
        localStorage.setItem(storageKey, JSON.stringify({ ...state, ...changes }));
      } catch (error) {
        if (previous === null) localStorage.removeItem(trashKey);
        else localStorage.setItem(trashKey, previous);
        throw error;
      }
    }
  } catch {
    trashError("Không thể cập nhật Thùng rác. Hãy kiểm tra dung lượng và quyền lưu của trình duyệt.");
    return false;
  }
  trash = nextTrash;
  updateTrashCount();
  if (changes) {
    Object.assign(state, changes);
    saveIndicator("Đã lưu");
    if (changes.draft) {
      for (const field of Object.keys(fields)) {
        if (renderedValues[field] === state.draft[field]) continue;
        renderField(field);
        fieldMessage(field);
      }
    } else {
      serializedLibrary = null;
      updateCollections();
      message("library-status");
      message("folder-status");
    }
  }
  return true;
}

function moveToTrash(entry, changes, text) {
  entry.time = Date.now();
  if (!commitTrash([entry, ...trash], changes)) return false;
  showNotice(text, entry);
  return true;
}

function removeTags(removed, promoted = new Set()) {
  const items = [];
  const tags = [];
  const merged = [];
  state.tags.forEach((tag, index) => {
    if (removed.has(tag)) items.push({ ...tag, index });
    else if (promoted.has(tag)) {
      const starred = { ...tag, starred: true };
      merged.push(starred);
      tags.push(starred);
    } else tags.push(tag);
  });
  if (!items.length) return false;
  const text = "Đã xóa " + numberFormat.format(items.length) + " hashtag.";
  const entry = { type: "tags", items };
  if (!moveToTrash(entry, { tags }, text)) return false;
  // Reverse the star merge only on immediate undo, never on later manual recovery.
  undoStarChanges = merged;
  return true;
}

function removeFolders(folders) {
  const ids = new Set(folders.map((folder) => folder.id));
  const items = [];
  const categories = state.categories.filter((folder, index) => {
    if (!ids.has(folder.id)) return true;
    items.push({ ...folder, index });
    return false;
  });
  let count = 0;
  const tags = state.tags.map((tag) => {
    if (!ids.has(tag.categoryId)) return tag;
    count++;
    return { ...tag, formerCategoryId: tag.categoryId, categoryId: "" };
  });
  const text = "Đã xóa " + numberFormat.format(items.length) + " thư mục.";
  if (!moveToTrash({ type: "folders", items }, { categories, tags }, text)) return;
  byId("create-category").focus({ preventScroll: true });
  if (count) {
    deletionDetail("library-status", "Đã chuyển " + numberFormat.format(count) + " hashtag vào “" + uncategorized + "”.");
  }
}

// Deleted items are already sorted by their positions in the original array.
function reinsert(current, items, recover) {
  const result = [];
  let cursor = 0;
  for (const item of items) {
    while (cursor < current.length && result.length < item.index) result.push(current[cursor++]);
    result.push(recover(item));
  }
  return result.concat(current.slice(cursor));
}

function restoredTags(entry, immediate) {
  const ids = new Set(state.categories.map((folder) => folder.id));
  const tags = reinsert(state.tags, entry.items, (item) => {
    const id = item.categoryId || item.formerCategoryId;
    const tag = { name: item.name, starred: item.starred, categoryId: ids.has(id) ? id : "" };
    if (id && !tag.categoryId) tag.formerCategoryId = id;
    return tag;
  });
  if (immediate && undoStarChanges.length) {
    const merged = new Set(undoStarChanges);
    return { tags: tags.map((tag) => merged.has(tag) ? { ...tag, starred: false } : tag) };
  }
  return { tags };
}

function restoredFolders(entry) {
  const names = new Set(state.categories.map((folder) => matchKey(folder.name)));
  const ids = new Set(state.categories.map((folder) => folder.id));
  const missing = entry.items.filter((folder) => !ids.has(folder.id));
  const categories = reinsert(state.categories, missing, (item) => {
    let name = item.name;
    let n = 2;
    while (names.has(matchKey(name))) name = item.name + " (" + n++ + ")";
    names.add(matchKey(name));
    return { id: item.id, name };
  });
  const restored = new Set(entry.items.map((folder) => folder.id));
  const tags = state.tags.map((tag) => {
    if (tag.categoryId || !restored.has(tag.formerCategoryId)) return tag;
    return { name: tag.name, categoryId: tag.formerCategoryId, starred: tag.starred };
  });
  return { categories, tags };
}

function restoreEntry(entry, immediate = false) {
  if (!entry || !trash.includes(entry)) return;
  const remaining = trash.filter((item) => item !== entry);
  const field = entry.type;
  let changes;
  if (isDraftEntry(entry)) {
    if (state.draft[field] && state.draft[field] !== entry.value) {
      if (immediate) return dismissNotice();
      const replacement = { type: field, time: Date.now(), ...snapshot(field) };
      askConfirm("Khôi phục " + fieldNames[field] + "?",
        "Nội dung hiện tại sẽ được chuyển vào Thùng rác để bạn có thể lấy lại sau.",
        "Khôi phục", () => {
          const draft = { ...state.draft, [field]: entry.value };
          if (commitTrash([replacement, ...remaining], { draft })) renderTrash("Đã đổi nội dung " + fieldNames[field] + ".");
        }, false);
      return;
    }
    changes = { draft: { ...state.draft, [field]: entry.value } };
  } else {
    changes = entry.type === "tags" ? restoredTags(entry, immediate) : restoredFolders(entry);
  }
  if (!commitTrash(remaining, changes)) return;
  if (immediate) {
    dismissNotice();
    if (isDraftEntry(entry)) focusSelection(field, entry.start, entry.end, entry.direction);
    else if (folderDialog.open) focusTagSelection();
    else if (entry.type === "folders") {
      selectFolder(entry.items[0].id);
      focusFolderTile(entry.items[0].id);
    }
  } else {
    renderTrash("Đã khôi phục " + trashLabel(entry).toLowerCase() + ".");
  }
}

function trashLabel(entry) {
  if (entry.type === "title") return "Tiêu đề";
  if (entry.type === "description") return "Mô tả";
  return numberFormat.format(entry.items.length) + (entry.type === "tags" ? " hashtag" : " thư mục");
}

function askConfirm(heading, text, label, action, danger = true) {
  byId("confirm-heading").textContent = heading;
  byId("confirm-text").textContent = text;
  const submit = byId("confirm-submit");
  submit.textContent = label;
  submit.className = danger ? "button button-danger" : "button button-primary";
  confirmAction = action;
  confirmDialog.showModal();
}

function purgeTrash(entry = null) {
  const next = entry ? trash.filter((item) => item !== entry) : [];
  const heading = entry ? "Xóa vĩnh viễn mục này?" : "Dọn thùng rác?";
  const text = entry ? "Mục này sẽ bị xóa vĩnh viễn và không thể khôi phục."
    : "Cả " + numberFormat.format(trash.length) + " mục sẽ bị xóa vĩnh viễn. Bạn không thể hoàn tác.";
  askConfirm(heading, text, "Xóa vĩnh viễn", () => {
    if (commitTrash(next)) renderTrash(entry ? "Đã xóa vĩnh viễn." : "Đã dọn thùng rác.");
  });
}

const deletedAt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });

function trashRow(entry) {
  const row = newElement("li", "trash-row");
  const label = trashLabel(entry);
  const icon = newElement("span", "trash-icon");
  icon.append(makeIcon(({ title: "type", description: "text", folders: "folder", tags: "hash" })[entry.type]));
  const info = newElement("div", "trash-info");
  const heading = newElement("div", "trash-meta");
  const time = newElement("time", "muted", deletedAt.format(entry.time));
  time.dateTime = new Date(entry.time).toISOString();
  heading.append(newElement("strong", "", label), time);
  const text = isDraftEntry(entry) ? entry.value : entry.items.map((item) => item.name).join(" · ");
  info.append(heading);
  if (text.length > 45 || text.includes("\n")) {
    const details = newElement("details", "trash-details");
    const preview = text.slice(0, 45).replace(/[\uD800-\uDBFF]$/, "").replaceAll("\n", " ");
    details.append(newElement("summary", "", preview + "…"),
      newElement("p", "", text));
    info.append(details);
  } else info.append(newElement("p", "", text));
  const actions = newElement("div", "item-actions");
  const restore = newElement("button", "button button-accent restore-entry", "Khôi phục");
  restore.type = "button";
  restore.prepend(makeIcon("restore-bin"));
  restore.addEventListener("click", () => restoreEntry(entry));
  const discard = iconButton("trash", "Xóa vĩnh viễn", () => purgeTrash(entry), "is-destructive");
  discard.setAttribute("aria-haspopup", "dialog");
  actions.append(restore, discard);
  row.append(icon, info, actions);
  return row;
}

function renderTrash(feedback = "") {
  const empty = trashReadError ? "Không đọc được Thùng rác trên trình duyệt này." : "Thùng rác trống";
  collection("trash-list", trash, empty, trashRow);
  if (!trash.length) byId("trash-list").firstChild.prepend(makeIcon("trash"));
  message("trash-status", feedback);
  if (trashDialog.open) {
    const target = byId("trash-list").querySelector("button") ?? trashDialog.querySelector("[data-close]");
    target.focus({ preventScroll: true });
  }
}

function updateCollections() {
  tagsByFolder = null;
  pickerMatches = null;
  addablePickerCount = null;
  renderLibrary();
  renderPicker();
  if (folderDialog.open) renderFolder();
}

function duplicateGroups() {
  const groups = new Map();
  for (const tag of state.tags) {
    const key = matchKey(tag.name);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(tag);
  }
  return [...groups.values()].filter((tags) => tags.length > 1);
}

function showDuplicates() {
  const groups = duplicateGroups();
  const count = groups.reduce((total, group) => total + group.length - 1, 0);
  byId("duplicate-summary").textContent = count
    ? "Thư viện có " + numberFormat.format(count) + " bản trùng của " + numberFormat.format(groups.length) + " hashtag."
    : "Không có hashtag trùng trong thư viện.";
  for (const id of ["duplicate-list", "duplicate-help", "duplicate-footer"]) byId(id).hidden = !count;
  collection("duplicate-list", groups, "", (tags) => {
    const item = newElement("li", "collection-item");
    const details = newElement("div");
    const folders = [...new Set(tags.map((tag) => getCategoryName(tag.categoryId)))];
    details.append(
      newElement("p", "item-name", tags[0].name),
      newElement("p", "item-category", folders.join(" · ")),
    );
    item.append(details, newElement("span", "muted duplicates-count", numberFormat.format(tags.length) + " bản"));
    return item;
  });
  byId("delete-duplicates").textContent = "Xóa bản trùng (" + numberFormat.format(count) + ")";
  duplicateDialog.showModal();
}

function deleteDuplicates() {
  const duplicates = new Set();
  const promoted = new Set();
  for (const [original, ...copies] of duplicateGroups()) {
    if (!original.starred && copies.some((tag) => tag.starred)) promoted.add(original);
    for (const tag of copies) duplicates.add(tag);
  }
  duplicateDialog.close();
  if (!removeTags(duplicates, promoted)) return;
  deletionDetail("folder-status", "Đã xóa " + numberFormat.format(duplicates.size) + " bản hashtag trùng trong thư viện.");
}

function confirmDelete(kind) {
  const isTags = kind === "tags";
  const heading = "Xóa toàn bộ " + (isTags ? "hashtag" : "thư mục") + "?";
  const text = isTags
    ? "Xóa " + numberFormat.format(state.tags.length) + " hashtag khỏi thư viện. Bạn có thể khôi phục từ Thùng rác."
    : "Xóa " + numberFormat.format(state.categories.length) + " thư mục. Các hashtag trong đó sẽ chuyển vào “" + uncategorized + "”.";
  askConfirm(heading, text, "Xóa toàn bộ", () => {
    if (isTags) {
      if (removeTags(new Set(state.tags))) byId("create-category").focus({ preventScroll: true });
    } else removeFolders(state.categories);
  });
}

function selectedCategory() {
  return state.categories.find((category) => category.id === selectedFolderId);
}

for (const [field, input] of Object.entries(fields)) listenToField(field, input);
byId("dismiss-notice").addEventListener("click", dismissNotice);
byId("undo-delete").addEventListener("click", () => restoreEntry(pendingUndo, true));
byId("open-trash").addEventListener("click", () => {
  dismissNotice();
  renderTrash();
  trashDialog.showModal();
  trashDialog.querySelector(".dialog-body").scrollTop = 0;
});
byId("empty-trash").addEventListener("click", () => purgeTrash());
trashDialog.addEventListener("close", () => {
  if (!trashDialog.open) byId("trash-list").replaceChildren();
});
byId("copy-draft").addEventListener("click", copyDraft);
copyDialog.addEventListener("close", () => { byId("copy-text").value = ""; });
// Move the live preview instead of rebuilding long drafts or duplicating IDs.
let previewScrollTop = 0;
byId("expand-preview").addEventListener("click", () => {
  previewScrollTop = previewBody.scrollTop;
  previewDialog.append(previewBody);
  previewDialog.showModal();
  previewBody.scrollTop = 0;
});
previewDialog.addEventListener("close", () => {
  if (previewDialog.open) return;
  previewPanel.append(previewBody);
  previewBody.scrollTop = previewScrollTop;
});
byId("editor").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const { action, field } = button.dataset;
  switch (action) {
    case "pick": openPicker(field); break;
    case "paste": void pasteFromClipboard(field); break;
    case "copy": void copyToClipboard(field); break;
    case "clear": clearField(field); break;
  }
});

picker.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !event.isComposing) {
    event.preventDefault();
    picker.close();
  }
});
pickerStarred.addEventListener("click", () => {
  pickerPage = 1;
  const pressed = pickerStarred.getAttribute("aria-pressed") === "true";
  pickerStarred.setAttribute("aria-pressed", String(!pressed));
  message("picker-status");
  renderPicker();
});
byId("picker-prev").addEventListener("click", () => {
  pickerPage--;
  renderPicker();
});
byId("picker-next").addEventListener("click", () => {
  pickerPage++;
  renderPicker();
});
byId("picker-folder-prev").addEventListener("click", () => {
  pickerFolderPage--;
  renderPickerFolders();
});
byId("picker-folder-next").addEventListener("click", () => {
  pickerFolderPage++;
  renderPickerFolders();
});
window.addEventListener("resize", () => {
  if (!notice.hidden) positionNotice();
  if (!picker.open) return;
  const size = measurePickerFolderPage();
  if (size === pickerFolderPageSize) return;
  const firstIndex = (pickerFolderPage - 1) * pickerFolderPageSize;
  pickerFolderPageSize = size;
  pickerFolderPage = Math.floor(firstIndex / size) + 1;
  renderPickerFolders();
});
byId("add-all").addEventListener("click", () => addTags(filteredTags()));
byId("tag-form").addEventListener("submit", saveTag);
byId("export-data").addEventListener("click", exportBackup);
byId("import-data").addEventListener("click", () => backupFile.click());
backupFile.addEventListener("change", () => void previewBackup());
byId("import-form").addEventListener("submit", importBackup);
importDialog.addEventListener("close", () => {
  pendingImport = null;
  byId("import-data").focus({ preventScroll: true });
});

byId("create-category").addEventListener("click", () => openCategoryEditor());
byId("picker-create").addEventListener("click", () => openCategoryEditor());
byId("category-form").addEventListener("submit", saveCategory);
editSelectedFolder.addEventListener("click", () => openCategoryEditor(selectedCategory()));
deleteSelectedFolder.addEventListener("click", () => removeFolders([selectedCategory()]));
maximizeFolder.addEventListener("click", () => {
  setFolderMaximized(folderDialog.dataset.maximized !== "true");
});
toggleFolderAdd.addEventListener("click", () => showBulkForm(bulkForm.hidden));
bulkForm.addEventListener("submit", saveBulkTags);
folderDialog.addEventListener("close", () => {
  if (folderDialog.open) return;
  if (notice.parentElement === folderDialog) {
    document.body.append(notice);
    positionNotice();
  }
  if (picker.open) pickerFolderList.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  else focusFolderTile(openFolderId);
  openFolderId = null;
  resetFolderRows();
});
editSelectedTag.addEventListener("click", () => openTagEditor(selectedTag));
deleteSelectedTag.addEventListener("click", () => deleteTag(selectedTag));
byId("check-duplicates").addEventListener("click", showDuplicates);
byId("delete-duplicates").addEventListener("click", deleteDuplicates);
byId("delete-all-tags").addEventListener("click", () => confirmDelete("tags"));
byId("delete-all-categories").addEventListener("click", () => confirmDelete("categories"));
byId("confirm-form").addEventListener("submit", (event) => {
  event.preventDefault();
  confirmDialog.close();
  confirmAction?.();
  confirmAction = null;
});
confirmDialog.addEventListener("close", () => {
  if (!confirmDialog.open) confirmAction = null;
});
for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => button.closest("dialog").close());
}

renderField("title");
renderField("description");
renderLibrary();
updateTrashCount();
