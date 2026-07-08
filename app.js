const API_BASE = "/api";

const state = {
  books: [],
  selectedBookId: "",
  selectedMemberId: "",
  bookQuery: "",
  memberQuery: "",
  collapsedMemberIds: new Set()
};

const els = {
  bookList: document.querySelector("#bookList"),
  treeRoot: document.querySelector("#treeRoot"),
  detailPanel: document.querySelector("#detailPanel"),
  bookTitle: document.querySelector("#bookTitle"),
  bookMeta: document.querySelector("#bookMeta"),
  viewNote: document.querySelector("#viewNote"),
  contentGrid: document.querySelector(".content-grid"),
  bookSearch: document.querySelector("#bookSearch"),
  memberSearch: document.querySelector("#memberSearch"),
  addBookBtn: document.querySelector("#addBookBtn"),
  editBookBtn: document.querySelector("#editBookBtn"),
  manageGenerationsBtn: document.querySelector("#manageGenerationsBtn"),
  deleteBookBtn: document.querySelector("#deleteBookBtn"),
  addMemberBtn: document.querySelector("#addMemberBtn"),
  bookDialog: document.querySelector("#bookDialog"),
  bookForm: document.querySelector("#bookForm"),
  bookDialogTitle: document.querySelector("#bookDialogTitle"),
  bookId: document.querySelector("#bookId"),
  surname: document.querySelector("#surname"),
  branch: document.querySelector("#branch"),
  bookDescription: document.querySelector("#bookDescription"),
  memberDialog: document.querySelector("#memberDialog"),
  memberForm: document.querySelector("#memberForm"),
  memberDialogTitle: document.querySelector("#memberDialogTitle"),
  memberId: document.querySelector("#memberId"),
  spouseOfId: document.querySelector("#spouseOfId"),
  memberName: document.querySelector("#memberName"),
  generationId: document.querySelector("#generationId"),
  gender: document.querySelector("#gender"),
  birthDate: document.querySelector("#birthDate"),
  parentId: document.querySelector("#parentId"),
  spouseSearch: document.querySelector("#spouseSearch"),
  spouseId: document.querySelector("#spouseId"),
  sortOrder: document.querySelector("#sortOrder"),
  photos: document.querySelector("#photos"),
  photoFiles: document.querySelector("#photoFiles"),
  keepUploadedRow: document.querySelector("#keepUploadedRow"),
  keepUploadedPhotos: document.querySelector("#keepUploadedPhotos"),
  bio: document.querySelector("#bio"),
  generationDialog: document.querySelector("#generationDialog"),
  generationEditor: document.querySelector("#generationEditor"),
  newGenerationName: document.querySelector("#newGenerationName"),
  newGenerationOrder: document.querySelector("#newGenerationOrder"),
  addGenerationBtn: document.querySelector("#addGenerationBtn")
};

function createId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function normalizeText(value) {
  return String(value || "").trim().toLowerCase();
}

function sortByOrder(items) {
  return [...items].sort((a, b) => {
    const order = Number(a.order ?? a.sortOrder ?? 0) - Number(b.order ?? b.sortOrder ?? 0);
    return order || String(a.name || "").localeCompare(String(b.name || ""), "zh-Hans-CN");
  });
}

function isUsableMember(member) {
  return Boolean(member?.id && String(member.name || "").trim());
}

function getSelectedBook() {
  return state.books.find((book) => book.id === state.selectedBookId) || null;
}

function getSelectedMember() {
  const book = getSelectedBook();
  return book?.members.find((member) => member.id === state.selectedMemberId) || null;
}

function getGenerationName(book, generationId) {
  if (!generationId) return "未选辈分";
  return book.generations.find((generation) => generation.id === generationId)?.name || "未选辈分";
}

function formatDate(value) {
  if (!value) return "未录入";
  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return value;
  return `${year}年${Number(month)}月${Number(day)}日`;
}

async function api(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "请求失败");
  }
  return data;
}

async function loadState() {
  try {
    const data = await api("/state");
    state.books = Array.isArray(data.books) ? data.books.map(normalizeBook) : [];
    const cleanedBooks = state.books.filter((book) => cleanBookRelations(book));
    state.selectedBookId = state.books[0]?.id || "";
    await Promise.all(cleanedBooks.map((book) => saveBook(book)));
    render();
  } catch (error) {
    els.treeRoot.innerHTML = `<div class="empty-state">无法连接服务器：${escapeHtml(error.message)}。请通过 npm start 启动项目。</div>`;
  }
}

function normalizeBook(book) {
  const generations = Array.isArray(book.generations) ? book.generations : [];
  const generationByName = new Map(generations.map((generation) => [generation.name, generation.id]));
  const members = Array.isArray(book.members)
    ? book.members.map((member) => {
        let generationId = member.generationId || "";
        if (!generationId && member.generation && generationByName.has(member.generation)) {
          generationId = generationByName.get(member.generation);
        }
        return {
          id: member.id || createId("member"),
          name: member.name || "",
          generationId,
          gender: member.gender || "男",
          birthDate: member.birthDate || "",
          parentId: member.parentId || "",
          spouseIds: Array.isArray(member.spouseIds) ? member.spouseIds : [],
          sortOrder: Number(member.sortOrder || 0),
          photos: Array.isArray(member.photos) ? member.photos : [],
          bio: member.bio || ""
        };
      })
    : [];

  return {
    id: book.id,
    surname: book.surname || "",
    branch: book.branch || "",
    description: book.description || "",
    generations: sortByOrder(generations),
    members
  };
}

async function saveBook(book) {
  cleanBookRelations(book);
  const saved = await api(`/books/${book.id}`, {
    method: "PUT",
    body: JSON.stringify(book)
  });
  const index = state.books.findIndex((item) => item.id === book.id);
  if (index !== -1) state.books[index] = normalizeBook(saved);
}

function cleanBookRelations(book) {
  let changed = false;
  const originalLength = book.members.length;
  book.members = book.members.filter((member) => member?.id);
  if (book.members.length !== originalLength) changed = true;

  const memberIds = new Set(book.members.map((member) => member.id));

  book.members.forEach((member) => {
    const parentId = member.parentId || "";
    if (parentId && !memberIds.has(parentId)) {
      member.parentId = "";
      changed = true;
    }

    const originalSpouseIds = Array.isArray(member.spouseIds) ? member.spouseIds : [];
    const validSpouseIds = [...new Set(originalSpouseIds)].filter((id) => id && id !== member.id && memberIds.has(id));
    if (validSpouseIds.length !== originalSpouseIds.length || validSpouseIds.some((id, index) => id !== originalSpouseIds[index])) {
      member.spouseIds = validSpouseIds;
      changed = true;
    }
  });

  book.members.forEach((member) => {
    (member.spouseIds || []).forEach((spouseId) => {
      const spouse = book.members.find((item) => item.id === spouseId);
      if (!spouse) return;
      spouse.spouseIds = Array.isArray(spouse.spouseIds) ? spouse.spouseIds : [];
      if (!spouse.spouseIds.includes(member.id)) {
        spouse.spouseIds.push(member.id);
        changed = true;
      }
    });
  });

  return changed;
}

function memberMatches(book, member, query) {
  if (!query) return true;
  const spouseNames = (member.spouseIds || [])
    .map((id) => book.members.find((item) => item.id === id)?.name)
    .filter(Boolean)
    .join(" ");
  const haystack = [
    member.name,
    getGenerationName(book, member.generationId),
    member.gender,
    member.birthDate,
    spouseNames,
    member.bio
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function addSpouseLink(book, memberId, spouseId) {
  if (!memberId || !spouseId || memberId === spouseId) return;
  const member = book.members.find((item) => item.id === memberId);
  const spouse = book.members.find((item) => item.id === spouseId);
  if (!member || !spouse) return;
  if ((member.spouseIds || []).length || (spouse.spouseIds || []).length) return;
  member.spouseIds = [...new Set([...(member.spouseIds || []), spouseId])];
  spouse.spouseIds = [...new Set([...(spouse.spouseIds || []), memberId])];
}

function memberLabel(book, member) {
  const parent = book.members.find((item) => item.id === member.parentId);
  const parts = [
    member.name || "未命名",
    member.gender || "未录入性别",
    member.birthDate || "未录入生日",
    getGenerationName(book, member.generationId)
  ];
  if (parent) parts.push(`父级：${parent.name}`);
  return parts.join("｜");
}

function memberSearchText(book, member) {
  return memberLabel(book, member).toLowerCase();
}

function isUnlinkedMember(member) {
  return isUsableMember(member) && !member.parentId && !member.generationId && !(member.spouseIds || []).length;
}

function getDescendantIds(book, memberId) {
  const ids = new Set();
  function collect(id) {
    book.members
      .filter((member) => member.parentId === id)
      .forEach((child) => {
        ids.add(child.id);
        collect(child.id);
      });
  }
  collect(memberId);
  return ids;
}

function getVisibleIds(book, query) {
  if (!query) return new Set(book.members.filter(isUsableMember).map((member) => member.id));
  const memberById = new Map(book.members.map((member) => [member.id, member]));
  const visibleIds = new Set();

  book.members.filter(isUsableMember).forEach((member) => {
    if (!memberMatches(book, member, query)) return;
    visibleIds.add(member.id);
    (member.spouseIds || []).forEach((spouseId) => visibleIds.add(spouseId));
    let current = member;
    while (current?.parentId) {
      visibleIds.add(current.parentId);
      current = memberById.get(current.parentId);
    }
  });

  return visibleIds;
}

function getRootMembers(book, visibleIds) {
  const roots = book.members.filter((member) => {
    const hasChildren = book.members.some((item) => item.parentId === member.id);
    const hasSpouse = (member.spouseIds || []).length > 0;
    const looksLikeMainLine = member.name.startsWith(book.surname) || hasChildren;
    const isSpouseAttachment = hasSpouse && !looksLikeMainLine;
    return !member.parentId && !isSpouseAttachment && visibleIds.has(member.id);
  });
  const fallbackRoots = book.members.filter((member) => !member.parentId && visibleIds.has(member.id));
  return sortByOrder(roots.length ? roots : fallbackRoots);
}

function renderBooks() {
  const query = normalizeText(state.bookQuery);
  const books = state.books.filter((book) =>
    [book.surname, book.branch, book.description].join(" ").toLowerCase().includes(query)
  );

  if (!books.length) {
    els.bookList.innerHTML = '<div class="empty-detail">没有匹配的族谱。</div>';
    return;
  }

  els.bookList.innerHTML = books
    .map((book) => {
      const active = book.id === state.selectedBookId ? " active" : "";
      return `
        <button class="book-card${active}" type="button" data-book-id="${book.id}">
          <strong>${escapeHtml(book.surname)}氏族谱</strong>
          <span>${escapeHtml(book.branch || "未填写堂号")} · ${book.members.filter(isUsableMember).length} 位成员 · ${book.generations.length} 个辈分</span>
        </button>
      `;
    })
    .join("");
}

function renderTree() {
  const book = getSelectedBook();
  if (!book) {
    els.bookTitle.textContent = "选择一本族谱";
    els.bookMeta.textContent = "族谱";
    els.viewNote.textContent = "";
    els.treeRoot.innerHTML = '<div class="empty-state">请先新增一本族谱。</div>';
    els.contentGrid.classList.add("detail-hidden");
    els.detailPanel.hidden = true;
    els.detailPanel.innerHTML = "";
    [els.editBookBtn, els.manageGenerationsBtn, els.deleteBookBtn, els.addMemberBtn].forEach((button) => {
      button.disabled = true;
    });
    return;
  }

  [els.editBookBtn, els.manageGenerationsBtn, els.deleteBookBtn, els.addMemberBtn].forEach((button) => {
    button.disabled = false;
  });

  els.bookTitle.textContent = `${book.surname}氏族谱`;
  const usableMemberCount = book.members.filter(isUsableMember).length;
  els.bookMeta.textContent = `${book.branch || "未填写堂号"} · ${usableMemberCount} 位成员`;
  els.viewNote.textContent = book.description || "竖向树按父级成员向下展开，配偶显示在同一家庭单元中。";

  if (!usableMemberCount) {
    els.treeRoot.innerHTML = '<div class="empty-state">这本族谱还没有成员，先新增最高辈分成员。</div>';
    renderDetail();
    return;
  }

  const query = normalizeText(state.memberQuery);
  const visibleIds = getVisibleIds(book, query);
  const relationVisibleIds = new Set(
    [...visibleIds].filter((id) => {
      const member = book.members.find((item) => item.id === id);
      return member && !isUnlinkedMember(member);
    })
  );
  const roots = getRootMembers(book, relationVisibleIds);
  const unlinkedMembers = sortByOrder(
    book.members.filter((member) => isUnlinkedMember(member) && visibleIds.has(member.id))
  );

  els.treeRoot.innerHTML = `
    <div class="tree-layout${unlinkedMembers.length ? " has-unlinked" : ""}">
      <section class="relation-tree-viewport" aria-label="关系树">
        ${
          roots.length
            ? `<div class="family-tree"><ul>${roots.map((member) => renderFamilyNode(book, member, relationVisibleIds)).join("")}</ul></div>`
            : '<div class="empty-state">还没有可显示的关系树成员。</div>'
        }
      </section>
      ${
        unlinkedMembers.length
          ? `<section class="unlinked-panel" aria-label="未关联成员">
              <div class="unlinked-head">
                <strong>未关联成员</strong>
                <span>${unlinkedMembers.length} 位</span>
              </div>
              <div class="unlinked-list">${unlinkedMembers.map((member) => renderUnlinkedMember(book, member)).join("")}</div>
            </section>`
          : ""
      }
    </div>
  `;
  renderDetail();
}

function renderFamilyNode(book, member, visibleIds, lineage = new Set()) {
  if (!member || lineage.has(member.id)) return "";
  const nextLineage = new Set([...lineage, member.id]);
  const children = sortByOrder(book.members.filter((item) => item.parentId === member.id && visibleIds.has(item.id)));
  const spouses = (member.spouseIds || [])
    .map((id) => book.members.find((item) => item.id === id))
    .filter((spouse) => spouse && visibleIds.has(spouse.id));
  const isSearching = Boolean(normalizeText(state.memberQuery));
  const isCollapsed = !isSearching && state.collapsedMemberIds.has(member.id);

  return `
    <li class="${spouses.length ? "has-spouse-branch" : ""}">
      <div class="family-unit${spouses.length ? " has-spouse" : ""}">
        <div class="couple-row">
          ${renderPersonButton(book, member, "bloodline")}
          ${
            spouses.length
              ? spouses
                  .map((spouse) => `<span class="couple-link" aria-hidden="true">=</span>${renderPersonButton(book, spouse, "spouse")}`)
                  .join("")
              : ""
          }
        </div>
        ${
          children.length
            ? `<button class="branch-toggle" type="button" data-toggle-member="${member.id}" aria-expanded="${!isCollapsed}">
                ${isCollapsed ? "展开" : "合并"} ${children.length}
              </button>`
            : ""
        }
      </div>
      ${children.length && !isCollapsed ? `<ul>${children.map((child) => renderFamilyNode(book, child, visibleIds, nextLineage)).join("")}</ul>` : ""}
    </li>
  `;
}

function renderPersonButton(book, member, type) {
  const selected = member.id === state.selectedMemberId ? " selected" : "";
  const generation = getGenerationName(book, member.generationId);
  const identity = [generation, member.birthDate || "未录入生日"].join(" · ");
  return `
    <button class="tree-person ${type}${selected}" type="button" data-member-id="${member.id}" title="${escapeHtml(memberLabel(book, member))}">
      <strong>${escapeHtml(member.name)}</strong>
      <span>${escapeHtml(type === "spouse" ? `配偶 · ${member.birthDate || "未录入生日"}` : identity)}</span>
    </button>
  `;
}

function renderUnlinkedMember(book, member) {
  const selected = member.id === state.selectedMemberId ? " selected" : "";
  return `
    <button class="unlinked-member${selected}" type="button" data-member-id="${member.id}" title="${escapeHtml(memberLabel(book, member))}">
      <strong>${escapeHtml(member.name)}</strong>
      <span>${escapeHtml([member.gender || "未录入性别", member.birthDate || "未录入生日"].join(" · "))}</span>
    </button>
  `;
}

function renderDetail() {
  const book = getSelectedBook();
  const member = getSelectedMember();

  if (!book || !member) {
    els.contentGrid.classList.add("detail-hidden");
    els.detailPanel.hidden = true;
    els.detailPanel.innerHTML = "";
    return;
  }

  els.contentGrid.classList.remove("detail-hidden");
  els.detailPanel.hidden = false;
  const parent = book.members.find((item) => item.id === member.parentId && isUsableMember(item));
  const children = book.members.filter((item) => item.parentId === member.id && isUsableMember(item));
  const spouses = (member.spouseIds || []).map((id) => book.members.find((item) => item.id === id)).filter(isUsableMember);
  const photos = Array.isArray(member.photos) ? member.photos.filter(Boolean) : [];

  els.detailPanel.innerHTML = `
    <div class="detail-head">
      <div class="detail-title-row">
        <div>
          <h3>${escapeHtml(member.name)}</h3>
          <p class="view-note">${escapeHtml(getGenerationName(book, member.generationId))}</p>
        </div>
        <div class="detail-actions">
          <button class="mini-button" type="button" data-add-child="${member.id}">子女</button>
          ${spouses.length ? "" : `<button class="mini-button" type="button" data-add-spouse="${member.id}">配偶</button>`}
          <button class="mini-button" type="button" data-edit-member="${member.id}">编辑</button>
          <button class="mini-button" type="button" data-delete-member="${member.id}">删除</button>
        </div>
      </div>
      <div class="meta-grid">
        <div class="meta-item"><span>姓名</span><strong>${escapeHtml(member.name)}</strong></div>
        <div class="meta-item"><span>性别</span><strong>${escapeHtml(member.gender || "未录入")}</strong></div>
        <div class="meta-item"><span>出生日期</span><strong>${escapeHtml(formatDate(member.birthDate))}</strong></div>
        <div class="meta-item"><span>辈分</span><strong>${escapeHtml(getGenerationName(book, member.generationId))}</strong></div>
        <div class="meta-item"><span>父级成员</span><strong>${escapeHtml(parent?.name || "最高辈分/未设置")}</strong></div>
        <div class="meta-item"><span>配偶</span><strong>${escapeHtml(spouses.map((spouse) => spouse.name).join("、") || "未录入")}</strong></div>
        <div class="meta-item"><span>子女人数</span><strong>${children.length}</strong></div>
        <div class="meta-item"><span>族谱</span><strong>${escapeHtml(book.surname)}氏</strong></div>
      </div>
    </div>
    ${
      photos.length
        ? `<div class="photo-grid">${photos
            .map((src) => `<img src="${escapeHtml(src)}" alt="${escapeHtml(member.name)}的图片" loading="lazy" />`)
            .join("")}</div>`
        : ""
    }
    <div class="bio-block">${escapeHtml(member.bio || "暂无个人简介。")}</div>
  `;
}

function renderGenerationEditor() {
  const book = getSelectedBook();
  if (!book) return;

  if (!book.generations.length) {
    els.generationEditor.innerHTML = '<div class="empty-detail">还没有辈分，请先添加。</div>';
    return;
  }

  els.generationEditor.innerHTML = sortByOrder(book.generations)
    .map(
      (generation) => `
        <div class="generation-row-item" data-generation-row="${generation.id}">
          <input value="${escapeHtml(generation.name)}" data-generation-name="${generation.id}" maxlength="16" />
          <input value="${Number(generation.order || 0)}" data-generation-order="${generation.id}" type="number" min="1" step="1" />
          <div class="detail-actions">
            <button class="mini-button" type="button" data-save-generation="${generation.id}">保存</button>
            <button class="mini-button" type="button" data-delete-generation="${generation.id}">删除</button>
          </div>
        </div>
      `
    )
    .join("");
}

function render() {
  renderBooks();
  renderTree();
}

function openBookDialog(book = null) {
  els.bookForm.reset();
  els.bookDialogTitle.textContent = book ? "编辑族谱" : "新增族谱";
  els.bookId.value = book?.id || "";
  els.surname.value = book?.surname || "";
  els.branch.value = book?.branch || "";
  els.bookDescription.value = book?.description || "";
  els.bookDialog.showModal();
}

function fillGenerationOptions(selectedId = "") {
  const book = getSelectedBook();
  const options = [
    '<option value="">不参与本族辈分/暂不选择</option>',
    ...(book ? sortByOrder(book.generations).map((generation) => `<option value="${generation.id}">${escapeHtml(generation.name)}</option>`) : [])
  ];
  els.generationId.innerHTML = options.join("");
  els.generationId.value = selectedId || "";
}

function fillParentOptions(currentMember = null, selectedParentId = "") {
  const book = getSelectedBook();
  if (!book) return;
  const forbidden = new Set(currentMember ? [currentMember.id, ...getDescendantIds(book, currentMember.id)] : []);
  els.parentId.innerHTML = [
    '<option value="">无，作为最高辈分/配偶</option>',
    ...sortByOrder(book.members)
      .filter((member) => isUsableMember(member) && !forbidden.has(member.id))
      .map((member) => `<option value="${member.id}">${escapeHtml(memberLabel(book, member))}</option>`)
  ].join("");
  els.parentId.value = selectedParentId || "";
}

function fillSpouseOptions(currentMember = null, selectedSpouseId = "", query = "") {
  const book = getSelectedBook();
  if (!book) return;
  const normalizedQuery = normalizeText(query);
  els.spouseId.innerHTML = [
    '<option value="">无</option>',
    ...sortByOrder(book.members)
      .filter((member) => {
        if (!isUsableMember(member)) return false;
        if (member.id === currentMember?.id) return false;
        const isSelected = member.id === selectedSpouseId;
        const hasSpouse = (member.spouseIds || []).length > 0;
        if (hasSpouse && !isSelected) return false;
        if (normalizedQuery && !memberSearchText(book, member).includes(normalizedQuery)) return false;
        return true;
      })
      .map((member) => `<option value="${member.id}">${escapeHtml(memberLabel(book, member))}</option>`)
  ].join("");
  els.spouseId.value = selectedSpouseId || "";
}

function openMemberDialog({ member = null, parentId = "", spouseOfId = "", generationId = "" } = {}) {
  const book = getSelectedBook();
  if (!book) return;

  els.memberForm.reset();
  els.memberDialogTitle.textContent = member ? "编辑成员" : spouseOfId ? "添加配偶" : "新增成员";
  els.memberId.value = member?.id || "";
  els.spouseOfId.value = spouseOfId || "";
  els.memberName.value = member?.name || "";
  fillGenerationOptions(member?.generationId || generationId || "");
  els.gender.value = member?.gender || "男";
  els.birthDate.value = member?.birthDate || "";
  fillParentOptions(member, member?.parentId || parentId);
  els.spouseSearch.value = "";
  fillSpouseOptions(member, spouseOfId || member?.spouseIds?.[0] || "");
  els.sortOrder.value = member?.sortOrder ?? 0;
  els.photos.value = (member?.photos || []).filter((src) => typeof src === "string" && !src.startsWith("data:image/")).join("\n");
  const hasUploadedPhotos = Boolean(member?.photos?.some((src) => typeof src === "string" && src.startsWith("data:image/")));
  els.keepUploadedRow.hidden = !hasUploadedPhotos;
  els.keepUploadedPhotos.checked = true;
  els.bio.value = member?.bio || "";
  els.memberDialog.showModal();
}

function getNextGeneration(book, parent) {
  const generations = sortByOrder(book.generations);
  const parentGeneration = generations.find((generation) => generation.id === parent.generationId);
  if (!parentGeneration) return null;
  return generations.find((generation) => Number(generation.order || 0) > Number(parentGeneration.order || 0)) || null;
}

async function openChildDialog(parentId) {
  const book = getSelectedBook();
  if (!book) return;
  const parent = book.members.find((member) => member.id === parentId);
  if (!parent) return;

  let childGeneration = getNextGeneration(book, parent);
  if (!childGeneration) {
    const parentGeneration = book.generations.find((generation) => generation.id === parent.generationId);
    const suggestedOrder = parentGeneration
      ? Number(parentGeneration.order || 0) + 1
      : Math.max(0, ...book.generations.map((generation) => Number(generation.order || 0))) + 1;
    const name = prompt("没有找到可用于子女的下一辈分，请先输入要添加的辈分名称：");
    if (!name?.trim()) return;

    childGeneration = {
      id: createId("generation"),
      name: name.trim(),
      order: suggestedOrder
    };
    const existing = book.generations.find((generation) => generation.name === childGeneration.name);
    if (existing) {
      childGeneration = existing;
    } else {
      book.generations.push(childGeneration);
      book.generations = sortByOrder(book.generations);
      await saveBook(book);
      render();
    }
  }

  openMemberDialog({ parentId, generationId: childGeneration.id });
}

async function readUploadedPhotos(files) {
  const imageFiles = [...files].filter((file) => file.type.startsWith("image/"));
  const reads = imageFiles.map(
    (file) =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      })
  );
  return Promise.all(reads);
}

function closeDialogs() {
  document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
}

els.addBookBtn.addEventListener("click", () => openBookDialog());

els.editBookBtn.addEventListener("click", () => {
  const book = getSelectedBook();
  if (book) openBookDialog(book);
});

els.manageGenerationsBtn.addEventListener("click", () => {
  renderGenerationEditor();
  const book = getSelectedBook();
  els.newGenerationOrder.value = String((book?.generations.length || 0) + 1);
  els.generationDialog.showModal();
});

els.deleteBookBtn.addEventListener("click", async () => {
  const book = getSelectedBook();
  if (!book) return;
  const confirmed = confirm(`确定删除《${book.surname}氏族谱》吗？此操作会同时删除本册所有成员。`);
  if (!confirmed) return;
  await api(`/books/${book.id}`, { method: "DELETE" });
  state.books = state.books.filter((item) => item.id !== book.id);
  state.selectedBookId = state.books[0]?.id || "";
  state.selectedMemberId = "";
  render();
});

els.addMemberBtn.addEventListener("click", () => openMemberDialog());

els.bookList.addEventListener("click", (event) => {
  const card = event.target.closest("[data-book-id]");
  if (!card) return;
  state.selectedBookId = card.dataset.bookId;
  state.selectedMemberId = "";
  state.memberQuery = "";
  state.collapsedMemberIds.clear();
  els.memberSearch.value = "";
  render();
});

els.treeRoot.addEventListener("click", (event) => {
  const toggle = event.target.closest("[data-toggle-member]");
  if (toggle) {
    const id = toggle.dataset.toggleMember;
    if (state.collapsedMemberIds.has(id)) {
      state.collapsedMemberIds.delete(id);
    } else {
      state.collapsedMemberIds.add(id);
    }
    renderTree();
    return;
  }

  const node = event.target.closest("[data-member-id]");
  if (!node) return;
  state.selectedMemberId = state.selectedMemberId === node.dataset.memberId ? "" : node.dataset.memberId;
  renderTree();
});

els.detailPanel.addEventListener("click", async (event) => {
  const book = getSelectedBook();
  if (!book) return;

  const addChild = event.target.closest("[data-add-child]");
  const addSpouse = event.target.closest("[data-add-spouse]");
  const editButton = event.target.closest("[data-edit-member]");
  const deleteButton = event.target.closest("[data-delete-member]");

  if (addChild) {
    await openChildDialog(addChild.dataset.addChild);
  }

  if (addSpouse) {
    openMemberDialog({ spouseOfId: addSpouse.dataset.addSpouse });
  }

  if (editButton) {
    const member = book.members.find((item) => item.id === editButton.dataset.editMember);
    if (member) openMemberDialog({ member });
  }

  if (deleteButton) {
    const member = book.members.find((item) => item.id === deleteButton.dataset.deleteMember);
    if (!member) return;
    const descendantIds = getDescendantIds(book, member.id);
    const countText = descendantIds.size ? `，并删除其下 ${descendantIds.size} 位后代` : "";
    const confirmed = confirm(`确定删除 ${member.name}${countText} 吗？`);
    if (!confirmed) return;
    const deleteIds = new Set([member.id, ...descendantIds]);
    book.members.forEach((item) => {
      item.spouseIds = (item.spouseIds || []).filter((id) => !deleteIds.has(id));
    });
    book.members = book.members.filter((item) => !deleteIds.has(item.id));
    state.selectedMemberId = "";
    await saveBook(book);
    render();
  }
});

els.generationEditor.addEventListener("click", async (event) => {
  const book = getSelectedBook();
  if (!book) return;

  const saveButton = event.target.closest("[data-save-generation]");
  const deleteButton = event.target.closest("[data-delete-generation]");

  if (saveButton) {
    const id = saveButton.dataset.saveGeneration;
    const generation = book.generations.find((item) => item.id === id);
    if (!generation) return;
    const name = els.generationEditor.querySelector(`[data-generation-name="${id}"]`).value.trim();
    const order = Number(els.generationEditor.querySelector(`[data-generation-order="${id}"]`).value || 0);
    if (!name) {
      alert("辈分名称不能为空");
      return;
    }
    generation.name = name;
    generation.order = order;
    book.generations = sortByOrder(book.generations);
    await saveBook(book);
    renderGenerationEditor();
    render();
  }

  if (deleteButton) {
    const id = deleteButton.dataset.deleteGeneration;
    const usedCount = book.members.filter((member) => member.generationId === id).length;
    const confirmed = confirm(usedCount ? `该辈分已有 ${usedCount} 位成员使用。删除后这些成员会变为未选辈分，确定删除吗？` : "确定删除这个辈分吗？");
    if (!confirmed) return;
    book.generations = book.generations.filter((generation) => generation.id !== id);
    book.members.forEach((member) => {
      if (member.generationId === id) member.generationId = "";
    });
    await saveBook(book);
    renderGenerationEditor();
    render();
  }
});

els.addGenerationBtn.addEventListener("click", async () => {
  const book = getSelectedBook();
  if (!book) return;
  const name = els.newGenerationName.value.trim();
  if (!name) {
    alert("请输入辈分名称");
    return;
  }
  book.generations.push({
    id: createId("generation"),
    name,
    order: Number(els.newGenerationOrder.value || book.generations.length + 1)
  });
  book.generations = sortByOrder(book.generations);
  await saveBook(book);
  els.newGenerationName.value = "";
  els.newGenerationOrder.value = String(book.generations.length + 1);
  renderGenerationEditor();
  render();
});

els.bookSearch.addEventListener("input", (event) => {
  state.bookQuery = event.target.value;
  renderBooks();
});

els.memberSearch.addEventListener("input", (event) => {
  state.memberQuery = event.target.value;
  renderTree();
});

els.spouseSearch.addEventListener("input", (event) => {
  const book = getSelectedBook();
  if (!book) return;
  const currentMember = book.members.find((member) => member.id === els.memberId.value) || null;
  const selectedSpouseId = els.spouseOfId.value || els.spouseId.value;
  fillSpouseOptions(currentMember, selectedSpouseId, event.target.value);
});

els.bookForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const id = els.bookId.value;

  if (id) {
    const book = getSelectedBook();
    if (!book) return;
    book.surname = els.surname.value.trim();
    book.branch = els.branch.value.trim();
    book.description = els.bookDescription.value.trim();
    await saveBook(book);
  } else {
    const created = await api("/books", {
      method: "POST",
      body: JSON.stringify({
        surname: els.surname.value.trim(),
        branch: els.branch.value.trim(),
        description: els.bookDescription.value.trim()
      })
    });
    state.books.push(normalizeBook(created));
    state.selectedBookId = created.id;
  }

  closeDialogs();
  render();
});

els.memberForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const book = getSelectedBook();
  if (!book) return;

  const id = els.memberId.value || createId("member");
  const existing = book.members.find((member) => member.id === id);
  const urlPhotos = els.photos.value
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const uploaded = els.photoFiles.files.length ? await readUploadedPhotos(els.photoFiles.files) : [];
  const existingDataPhotos =
    existing && els.keepUploadedPhotos.checked
      ? (existing.photos || []).filter((src) => typeof src === "string" && src.startsWith("data:image/"))
      : [];

  const payload = {
    id,
    name: els.memberName.value.trim(),
    generationId: els.generationId.value,
    gender: els.gender.value,
    birthDate: els.birthDate.value,
    parentId: els.parentId.value,
    spouseIds: existing?.spouseIds || [],
    sortOrder: Number(els.sortOrder.value || 0),
    photos: [...urlPhotos, ...existingDataPhotos, ...uploaded],
    bio: els.bio.value.trim()
  };

  if (existing) {
    Object.assign(existing, payload);
  } else {
    book.members.push(payload);
  }

  addSpouseLink(book, id, els.spouseOfId.value || els.spouseId.value);
  state.selectedMemberId = id;
  await saveBook(book);
  closeDialogs();
  render();
});

document.addEventListener("click", (event) => {
  if (event.target.matches("[data-close-dialog]")) closeDialogs();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeDialogs();
});

loadState();
