import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Copy, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import type { MenuItem, Product, RecipeLine } from '../types';

export const RecipesPage: React.FC = () => {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [menuSearch, setMenuSearch] = useState('');
  const [ingredientQuery, setIngredientQuery] = useState('');
  const [showIngDropdown, setShowIngDropdown] = useState(false);

  const [draftLines, setDraftLines] = useState<RecipeLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Add / Edit Menu Item Modal
  const [showMenuModal, setShowMenuModal] = useState(false);
  const [editingMenu, setEditingMenu] = useState<MenuItem | null>(null);
  const [menuName, setMenuName] = useState('');
  const [menuCategory, setMenuCategory] = useState('Cà phê');
  const [savingMenu, setSavingMenu] = useState(false);

  // Delete Menu Item Confirm Modal
  const [deletingMenu, setDeletingMenu] = useState<MenuItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadData = useCallback(async (keepSelectedId?: number | null, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [menus, prods] = await Promise.all([
        apiRequest<MenuItem[]>('/menu-items'),
        apiRequest<Product[]>('/products?activeOnly=true'),
      ]);
      setMenuItems(menus);
      setProducts(prods);

      const targetId = keepSelectedId ?? selectedId ?? (menus[0]?.id ?? null);
      if (targetId && menus.some((m) => m.id === targetId)) {
        setSelectedId(targetId);
        const found = menus.find((m) => m.id === targetId)!;
        setDraftLines(found.recipes.map((r) => ({ ...r })));
      } else if (menus.length > 0) {
        setSelectedId(menus[0].id);
        setDraftLines(menus[0].recipes.map((r) => ({ ...r })));
      } else {
        setSelectedId(null);
        setDraftLines([]);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải danh sách món & công thức.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedMenu = useMemo(
    () => menuItems.find((m) => m.id === selectedId) ?? null,
    [menuItems, selectedId]
  );

  const filteredMenus = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return menuItems.filter((m) => !q || m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q));
  }, [menuItems, menuSearch]);

  const availableProducts = useMemo(() => {
    const usedIds = new Set(draftLines.map((l) => l.productId));
    const q = ingredientQuery.trim().toLowerCase();
    return products
      .filter((p) => !usedIds.has(p.id))
      .filter((p) => !q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q))
      .slice(0, 10);
  }, [products, draftLines, ingredientQuery]);

  const selectMenu = (item: MenuItem) => {
    setSelectedId(item.id);
    setDraftLines(item.recipes.map((r) => ({ ...r })));
    setSuccessMsg(null);
    setError(null);
  };

  const addIngredient = (p: Product) => {
    const base = p.baseUnit || p.unit;
    setDraftLines((prev) => [
      ...prev,
      {
        id: null,
        productId: p.id,
        productCode: p.code,
        productName: p.name,
        warehouseUnit: p.unit,
        baseUnit: base,
        conversionRate: p.conversionRate,
        quantityPerUnit: 1,
        recipeUnit: base,
        note: null,
      },
    ]);
    setIngredientQuery('');
    setShowIngDropdown(false);
    setSuccessMsg(null);
  };

  const updateLine = (productId: number, patch: Partial<RecipeLine>) => {
    setDraftLines((prev) =>
      prev.map((l) => (l.productId === productId ? { ...l, ...patch } : l))
    );
  };

  const removeLine = (productId: number) => {
    setDraftLines((prev) => prev.filter((l) => l.productId !== productId));
  };

  const handleSaveRecipes = async () => {
    if (!selectedMenu) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest<MenuItem>(`/menu-items/${selectedMenu.id}/recipes`, {
        method: 'PUT',
        body: JSON.stringify({
          items: draftLines.map((l) => ({
            productId: l.productId,
            quantityPerUnit: l.quantityPerUnit,
            recipeUnit: l.recipeUnit,
            conversionRate: l.conversionRate,
            note: l.note,
          })),
        }),
      });
      setSuccessMsg(`Đã lưu công thức "${selectedMenu.name}" và đồng bộ quy đổi kho!`);
      await loadData(selectedMenu.id, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể lưu công thức.');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!selectedMenu) return;
    setError(null);
    setSuccessMsg(null);
    try {
      const created = await apiRequest<MenuItem>(`/menu-items/${selectedMenu.id}/duplicate`, {
        method: 'POST',
      });
      setSuccessMsg(`Đã nhân bản thành món "${created.name}".`);
      await loadData(created.id, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể nhân bản công thức.');
    }
  };

  const openCreateMenu = () => {
    setEditingMenu(null);
    setMenuName('');
    setMenuCategory('Cà phê');
    setShowMenuModal(true);
  };

  const openEditMenu = (item: MenuItem) => {
    setEditingMenu(item);
    setMenuName(item.name);
    setMenuCategory(item.category || '');
    setShowMenuModal(true);
  };

  const handleSaveMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMenu(true);
    setError(null);
    try {
      if (editingMenu) {
        const updated = await apiRequest<MenuItem>(`/menu-items/${editingMenu.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: menuName.trim(),
            category: menuCategory.trim() || null,
          }),
        });
        setShowMenuModal(false);
        setSuccessMsg(`Đã cập nhật món "${updated.name}".`);
        await loadData(updated.id, true);
      } else {
        const created = await apiRequest<MenuItem>('/menu-items', {
          method: 'POST',
          body: JSON.stringify({
            name: menuName.trim(),
            category: menuCategory.trim() || null,
          }),
        });
        setShowMenuModal(false);
        setSuccessMsg(`Đã thêm món "${created.name}".`);
        await loadData(created.id, true);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể lưu món bán.');
    } finally {
      setSavingMenu(false);
    }
  };

  const handleDeleteMenu = async () => {
    if (!deletingMenu) return;
    setIsDeleting(true);
    setError(null);
    try {
      const deletedName = deletingMenu.name;
      const wasSelected = deletingMenu.id === selectedId;
      await apiRequest(`/menu-items/${deletingMenu.id}`, { method: 'DELETE' });
      setDeletingMenu(null);
      setSuccessMsg(`Đã xóa món "${deletedName}".`);
      await loadData(wasSelected ? null : selectedId, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể xóa món bán.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4 lg:h-full lg:overflow-y-auto lg:pr-1">
      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="px-4 py-3 rounded-xl bg-[#EAF6EE] border border-emerald-200 text-[#1E7E45] text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Danh sách món bán */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-[#EAE2DC] p-4 space-y-3 h-fit">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#2D1E1B]">Danh sách món bán</h2>
            <button
              onClick={openCreateMenu}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm món mới</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8D6E63] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={menuSearch}
              onChange={(e) => setMenuSearch(e.target.value)}
              placeholder="Tìm tên món bán..."
              className="w-full pl-8 pr-3 py-2 rounded-full border border-[#E6DDD8] bg-[#FAF8F6] text-xs focus:outline-none focus:bg-white focus:border-[#4E342E]"
            />
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto">
            {loading ? (
              <div className="py-8 text-center text-xs text-[#8D6E63]">Đang tải món bán...</div>
            ) : filteredMenus.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#8D6E63]">
                Chưa có món bán nào. Bấm <strong>+ Thêm món mới</strong> để bắt đầu.
              </div>
            ) : (
              filteredMenus.map((item) => {
                const isSelected = item.id === selectedId;
                return (
                  <div
                    key={item.id}
                    onClick={() => selectMenu(item)}
                    className={`w-full text-left px-3.5 py-3 rounded-xl border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-[#F5EFEA] border-[#4E342E]'
                        : 'bg-white border-[#EAE2DC] hover:bg-[#FAF6F2]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-[#2D1E1B] truncate">{item.name}</div>
                      <div className="text-[11px] text-[#8D6E63] mt-0.5 truncate">
                        {item.category || 'Đồ uống'}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2.5 py-1 rounded-full bg-white border border-[#E6DDD8] text-[11px] font-semibold text-[#5D4037]">
                        {item.recipes.length} nguyên liệu
                      </span>
                      <button
                        type="button"
                        title="Sửa tên món"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditMenu(item);
                        }}
                        className="p-1.5 rounded-lg hover:bg-white text-[#5D4037] hover:text-[#4E342E] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Xóa món"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeletingMenu(item);
                        }}
                        className="p-1.5 rounded-lg hover:bg-red-50 text-[#8D6E63] hover:text-[#C62828] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Chi tiết công thức */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#EAE2DC] p-5 space-y-4">
          {!selectedMenu ? (
            <div className="py-16 text-center text-sm text-[#8D6E63]">
              Chọn hoặc thêm một món bán bên trái để thiết lập công thức định mức.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EFE8E3]">
                <div>
                  <h2 className="text-base font-bold text-[#2D1E1B]">
                    Chi tiết công thức : {selectedMenu.name}
                  </h2>
                  <p className="text-xs text-[#8D6E63] mt-0.5">
                    Định mức tiêu hao tự động cho mỗi ly bán ra
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDuplicate}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#DDD3CC] bg-white hover:bg-[#FAF6F2] text-xs font-semibold text-[#4E342E] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Nhân bản công thức</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveRecipes}
                    className="px-4 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold shadow-sm disabled:opacity-60 cursor-pointer"
                  >
                    {saving ? 'Đang lưu...' : 'Lưu công thức'}
                  </button>
                </div>
              </div>

              {/* Ingredient search dropdown */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ingredientQuery}
                  onFocus={() => setShowIngDropdown(true)}
                  onChange={(e) => {
                    setIngredientQuery(e.target.value);
                    setShowIngDropdown(true);
                  }}
                  placeholder="Tìm nguyên liệu trong kho để thêm vào công thức..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E6DDD8] text-sm focus:outline-none focus:bg-white focus:border-[#4E342E]"
                />
                {showIngDropdown && availableProducts.length > 0 && (
                  <div className="absolute z-20 mt-1 w-full bg-white rounded-xl border border-[#EAE2DC] shadow-lg max-h-60 overflow-y-auto divide-y divide-[#F2ECE8]">
                    {availableProducts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => addIngredient(p)}
                        className="w-full px-4 py-2.5 text-left hover:bg-[#FAF6F2] flex items-center justify-between text-sm cursor-pointer"
                      >
                        <div>
                          <span className="font-mono text-xs font-bold text-[#4E342E] mr-2">
                            {p.code}
                          </span>
                          <span className="font-medium text-[#2D1E1B]">{p.name}</span>
                        </div>
                        <span className="text-xs text-[#8D6E63]">
                          1 {p.unit} = {p.conversionRate} {p.baseUnit || p.unit}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Recipe Lines Table */}
              <div className="border border-[#EAE2DC] rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left min-w-[560px]">
                  <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-xs text-[#795548]">
                    <tr>
                      <th className="px-3.5 py-2.5">Mã kho</th>
                      <th className="px-3.5 py-2.5">Tên nguyên liệu</th>
                      <th className="px-3.5 py-2.5">Định mức / 1 món</th>
                      <th className="px-3.5 py-2.5">Quy đổi kho (tự nhập)</th>
                      <th className="px-3.5 py-2.5 text-center">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE8]">
                    {draftLines.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#8D6E63]">
                          Chưa có nguyên liệu trong công thức. Tìm và thêm nguyên liệu ở ô phía trên.
                        </td>
                      </tr>
                    ) : (
                      draftLines.map((line) => (
                        <tr key={line.productId} className="hover:bg-[#FAF8F6]">
                          <td className="px-3.5 py-3 font-mono text-xs text-[#795548]">
                            {line.productCode}
                          </td>
                          <td className="px-3.5 py-3 font-semibold text-[#2D1E1B]">
                            {line.productName}
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="inline-flex items-center gap-2">
                              <input
                                type="number"
                                min="0.001"
                                step="any"
                                value={line.quantityPerUnit}
                                onChange={(e) =>
                                  updateLine(line.productId, {
                                    quantityPerUnit: Number(e.target.value),
                                  })
                                }
                                className="w-20 px-2.5 py-1 rounded-lg border border-[#DDD3CC] text-center font-semibold text-[#2D1E1B]"
                              />
                              <span className="text-xs text-[#5D4037]">{line.recipeUnit}</span>
                            </div>
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="inline-flex items-center gap-1.5 text-xs text-[#5D4037]">
                              <span>1 {line.warehouseUnit} =</span>
                              <input
                                type="number"
                                min="0.0001"
                                step="any"
                                value={line.conversionRate}
                                onChange={(e) =>
                                  updateLine(line.productId, {
                                    conversionRate: Number(e.target.value),
                                  })
                                }
                                className="w-20 px-2 py-1 rounded-lg border border-[#DDD3CC] text-center font-semibold text-[#2D1E1B]"
                              />
                              <span>{line.baseUnit}</span>
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-center">
                            <button
                              type="button"
                              onClick={() => removeLine(line.productId)}
                              className="p-1.5 rounded-lg text-[#8D6E63] hover:text-[#C62828] hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <p className="text-[11px] text-[#8D6E63]">
                * Số quy đổi kho bạn nhập ở đây sẽ tự động lưu vào danh mục nguyên liệu để tính hao hụt.
              </p>
            </>
          )}
        </div>
      </div>

      {/* Add / Edit Menu Item Modal */}
      {showMenuModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2D1E1B]">
                {editingMenu ? 'Sửa thông tin món bán' : 'Thêm món bán mới'}
              </h2>
              <button
                onClick={() => setShowMenuModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMenu} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">Tên món bán *</label>
                <input
                  type="text"
                  required
                  value={menuName}
                  onChange={(e) => setMenuName(e.target.value)}
                  placeholder="Ví dụ: Cà phê sữa đá"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">Nhóm món</label>
                <input
                  type="text"
                  value={menuCategory}
                  onChange={(e) => setMenuCategory(e.target.value)}
                  placeholder="Ví dụ: Cà phê pha máy, Trà trái cây..."
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMenuModal(false)}
                  className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingMenu}
                  className="px-5 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold cursor-pointer"
                >
                  {savingMenu ? 'Đang lưu...' : editingMenu ? 'Lưu thay đổi' : 'Tạo món'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Menu Item Confirm Modal */}
      {deletingMenu && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-base font-bold text-[#2D1E1B]">Xác nhận xóa món bán</h2>
            <p className="text-sm text-[#5D4037]">
              Bạn có chắc chắn muốn xóa món <strong>{deletingMenu.name}</strong> và toàn bộ công thức định mức của món này không?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingMenu(null)}
                className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteMenu}
                className="px-5 py-2 rounded-full bg-[#C62828] hover:bg-red-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
