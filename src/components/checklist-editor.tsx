'use client';

import { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { checklistLimit, checklistTextLimit, type ChecklistItem } from '@/lib/checklist';

export function ChecklistEditor({items, onChange, disabled=false}: {
  items: ChecklistItem[];
  onChange: (items: ChecklistItem[]) => void;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState('');
  const canAdd = draft.trim().length > 0 && items.length < checklistLimit;
  function add() {
    if (!canAdd || disabled) return;
    onChange([...items, {id: crypto.randomUUID(), text: draft.trim(), done: false}]);
    setDraft('');
  }
  return <fieldset className="checklist-editor" dir="rtl" disabled={disabled}>
    <legend>רשימת הכנה</legend>
    {items.length > 0 && <>
      <p role="status">{items.filter(item => item.done).length} מתוך {items.length} הושלמו</p>
      <ul>{items.map(item => <li key={item.id}>
        <button type="button" className="checklist-item-toggle" role="checkbox" aria-checked={item.done}
          onClick={() => onChange(items.map(entry => entry.id === item.id ? {...entry, done: !entry.done} : entry))}>
          <span className="checklist-item-box" aria-hidden="true">{item.done && <Check size={15}/>}</span>
          <bdi className="checklist-item-text">{item.text}</bdi>
        </button>
        <button type="button" className="icon-button" aria-label={'הסרת ' + item.text}
          onClick={() => onChange(items.filter(entry => entry.id !== item.id))}><X size={16}/></button>
      </li>)}</ul>
    </>}
    {items.length < checklistLimit && <div className="checklist-add">
      <input aria-label="פריט להכנה" placeholder="מה צריך לעשות?" value={draft} maxLength={checklistTextLimit}
        onChange={event => setDraft(event.target.value)}
        onKeyDown={event => {if (event.key === 'Enter' && !event.nativeEvent.isComposing) {event.preventDefault(); add();}}}/>
      <button type="button" className="button secondary" disabled={!canAdd} onClick={add}><Plus size={16}/>הוספה</button>
    </div>}
  </fieldset>;
}
