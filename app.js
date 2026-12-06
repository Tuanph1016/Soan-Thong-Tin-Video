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
const uncategorized = "Chưa phân loại";
const segmenter = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("vi", { granularity: "grapheme" })
  : null;
const numberFormat = new Intl.NumberFormat("vi");
const tagNamePattern = /^#[\p{L}\p{M}\p{Nd}_]+$/u;
const tagInTextPattern = /(?<![#\p{L}\p{M}\p{Nd}_])#[\p{L}\p{M}\p{Nd}_]+/gu;
const tagLinePattern = /^[^\S\n]*#[\p{L}\p{M}\p{Nd}_]+(?:[^\S\n]+#[\p{L}\p{M}\p{Nd}_]+)*[^\S\n]*$/u;

const picker = byId("picker");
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
  byId("save-icon").setAttribute("href", tone === "error" ? "#i-alert" : "#i-check");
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
    if (typeof category?.id !== "string" || !/^c-[\w-]+$/.test(category.id)) continue;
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
    node.textContent = field === "title" ? "Chưa có tiêu đề" : "Chưa có mô tả";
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

function listenToField(field, input) {
  let composing = false;
  let beforeEdit = null;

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
  pickerFolderList.querySelector("button")?.focus({ preventScroll: true });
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
  tagDialog.close();
  saveState();
  updateCollections();
  focusTagSelection();
  message("folder-status", "Đã cập nhật " + name + ".");
}

function deleteTag(tag) {
  state.tags = state.tags.filter((entry) => entry !== tag);
  saveState();
  updateCollections();
  focusTagSelection();
  message("folder-status", "Đã xóa " + tag.name + " khỏi thư mục.");
}

function renderLibrary() {
  byId("library-count").textContent = numberFormat.format(state.tags.length) + " hashtag · "
    + numberFormat.format(state.categories.length) + " thư mục";
  byId("delete-all-tags").hidden = state.tags.length === 0;
  byId("delete-all-categories").hidden = state.categories.length === 0;
  const folders = [...state.categories];
  if (tagsInFolder("").length) folders.push({ id: "", name: uncategorized });
  collection("library-list", folders, "Bấm Tạo thư mục để bắt đầu thêm hashtag.", (folder) => {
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

function removeCategory(category) {
  state.categories = state.categories.filter((entry) => entry !== category);
  let count = 0;
  for (const tag of state.tags) {
    if (tag.categoryId === category.id) {
      tag.categoryId = "";
      count++;
    }
  }
  saveState();
  updateCollections();
  byId("create-category").focus({ preventScroll: true });
  const moved = count ? " Đã chuyển " + numberFormat.format(count) + " hashtag vào “" + uncategorized + "”." : "";
  message("library-status", "Đã xóa thư mục “" + category.name + "”." + moved);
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
  for (const [original, ...copies] of duplicateGroups()) {
    original.starred ||= copies.some((tag) => tag.starred);
    for (const tag of copies) duplicates.add(tag);
  }
  state.tags = state.tags.filter((tag) => !duplicates.has(tag));
  saveState();
  updateCollections();
  duplicateDialog.close();
  message("folder-status", "Đã xóa " + numberFormat.format(duplicates.size) + " bản hashtag trùng trong thư viện.");
}

function confirmDelete(kind) {
  const isTags = kind === "tags";
  byId("confirm-heading").textContent = "Xóa toàn bộ " + (isTags ? "hashtag" : "thư mục") + "?";
  byId("confirm-text").textContent = isTags
    ? "Xóa " + numberFormat.format(state.tags.length) + " hashtag khỏi thư viện. Thư mục và bản nháp được giữ lại."
    : "Xóa " + numberFormat.format(state.categories.length) + " thư mục. Các hashtag trong đó sẽ chuyển vào “" + uncategorized + "”.";
  confirmAction = () => {
    if (isTags) {
      state.tags = [];
      message("library-status", "Đã xóa toàn bộ hashtag trong thư viện.");
    } else {
      state.categories = [];
      for (const tag of state.tags) tag.categoryId = "";
      message("library-status", "Đã xóa toàn bộ thư mục.");
    }
    saveState();
    updateCollections();
    byId("create-category").focus({ preventScroll: true });
  };
  confirmDialog.showModal();
}

function selectedCategory() {
  return state.categories.find((category) => category.id === selectedFolderId);
}

for (const [field, input] of Object.entries(fields)) listenToField(field, input);
byId("editor").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const { action, field } = button.dataset;
  switch (action) {
    case "pick": openPicker(field); break;
    case "paste": void pasteFromClipboard(field); break;
    case "copy": void copyToClipboard(field); break;
    case "clear":
      setDraft(field, "");
      focusSelection(field, 0);
      fieldMessage(field, "Đã xóa " + fieldNames[field] + ".");
      break;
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
byId("category-form").addEventListener("submit", saveCategory);
editSelectedFolder.addEventListener("click", () => openCategoryEditor(selectedCategory()));
deleteSelectedFolder.addEventListener("click", () => removeCategory(selectedCategory()));
maximizeFolder.addEventListener("click", () => {
  setFolderMaximized(folderDialog.dataset.maximized !== "true");
});
toggleFolderAdd.addEventListener("click", () => showBulkForm(bulkForm.hidden));
bulkForm.addEventListener("submit", saveBulkTags);
folderDialog.addEventListener("close", () => {
  if (folderDialog.open) return;
  focusFolderTile(openFolderId);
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
for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => button.closest("dialog").close());
}

renderField("title");
renderField("description");
renderLibrary();
