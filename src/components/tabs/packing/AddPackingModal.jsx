import { useState } from 'react'
import Button from '../../shared/Button'
import Modal from '../../shared/Modal'
import Select, { SelectItem } from '../../shared/Select'
import { CATEGORIES } from './packingData'

export default function AddPackingModal({ isOpen, onClose, onAdd, defaultAssignee }) {
  const [itemData, setItemData] = useState({
    name: '',
    category: 'misc',
    qty: 1
  })

  const handleSubmit = (e) => {
    e?.preventDefault()
    if (!itemData.name.trim()) return
    onAdd({
      name: itemData.name.trim(),
      category: itemData.category,
      qty: Math.max(1, Math.floor(Number(itemData.qty)) || 1),
      notes: '',
      packed: false,
      assignee: defaultAssignee || []
    })
    setItemData({ name: '', category: 'misc', qty: 1 })
    onClose()
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="🧳 Add New Item">
      <form noValidate onSubmit={handleSubmit} className="p-6 space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-text-muted uppercase tracking-wider">Item Name</label>
          <input
            value={itemData.name}
            onChange={e => setItemData(prev => ({ ...prev, name: e.target.value }))}
            placeholder="e.g. Universal Adapter"
            className="w-full text-sm bg-bg-input border border-border rounded-[var(--radius-md)] text-text-primary px-3 py-2 focus:outline-none focus:border-accent transition-colors"
            autoFocus
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-muted uppercase tracking-wider">Category</label>
            <Select aria-label="Category" value={itemData.category} onValueChange={v => setItemData(prev => ({ ...prev, category: v }))}>
              {CATEGORIES.map(c => (
                <SelectItem key={c.id} value={c.id}>
                  {c.emoji} {c.label}
                </SelectItem>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-muted uppercase tracking-wider">Quantity</label>
            <input
              type="number" inputMode="decimal"
              value={itemData.qty}
              onChange={e => setItemData(prev => ({ ...prev, qty: e.target.value }))}
              className="w-full text-sm bg-bg-input border border-border rounded-[var(--radius-md)] text-text-primary px-3 py-2 focus:outline-none focus:border-accent transition-colors"
              min="1"
              step="1"
            />
          </div>
        </div>

        <div className="pt-4 flex justify-end gap-3 border-t border-border mt-6">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!itemData.name.trim()}>
            Add Item
          </Button>
        </div>
      </form>
    </Modal>
  )
}
