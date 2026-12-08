import { useEffect, useId, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCaretDown } from '@fortawesome/free-solid-svg-icons';

export type PillOption = { value: string; label: string; group?: string };

/*
 * A pill-shaped dropdown whose list always opens directly under the pill.
 * Native <select> lists are drawn by the browser and can open far from the
 * control, so every dropdown in the app uses this instead.
 * Keyboard: Enter/Space/ArrowDown open; arrows move; Enter picks; Escape closes.
 */
export const PillSelect = ({
	label,
	value,
	options,
	onChange,
	className,
}: {
	className?: string; // extra class, e.g. a wider or narrower pill
	label: string; // accessible name, e.g. "Filter bills"
	value: string;
	options: PillOption[];
	onChange: (value: string) => void;
}) => {
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(0); // highlighted option while open
	const rootRef = useRef<HTMLDivElement | null>(null);
	const buttonRef = useRef<HTMLButtonElement | null>(null);
	const listId = useId();
	const selected = options.find((o) => o.value === value) ?? options[0];

	// Close on a click outside.
	useEffect(() => {
		if (!open) return;
		const onDown = (e: MouseEvent) => {
			if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
		};
		document.addEventListener('mousedown', onDown);
		return () => document.removeEventListener('mousedown', onDown);
	}, [open]);

	const openList = () => {
		setActive(Math.max(0, options.indexOf(selected)));
		setOpen(true);
	};

	const pick = (option: PillOption) => {
		setOpen(false);
		buttonRef.current?.focus();
		if (option.value !== value) onChange(option.value);
	};

	const onKeyDown = (e: React.KeyboardEvent) => {
		if (!open) {
			if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
				e.preventDefault();
				openList();
			}
			return;
		}
		if (e.key === 'Escape') {
			e.preventDefault();
			setOpen(false);
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			setActive((i) => Math.min(options.length - 1, i + 1));
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			setActive((i) => Math.max(0, i - 1));
		} else if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			pick(options[active]);
		} else if (e.key === 'Tab') {
			setOpen(false);
		}
	};

	return (
		<div
			ref={rootRef}
			className={`pill-select${className ? ` ${className}` : ''}`}
			onKeyDown={onKeyDown}>
			<button
				ref={buttonRef}
				type='button'
				className='pill-select_button'
				aria-label={`${label}: ${selected?.label ?? ''}`}
				aria-haspopup='listbox'
				aria-expanded={open}
				aria-controls={listId}
				aria-activedescendant={open ? `${listId}-${active}` : undefined}
				onClick={() => (open ? setOpen(false) : openList())}>
				<span className='pill-select_value'>{selected?.label}</span>
				<FontAwesomeIcon
					icon={faCaretDown}
					className='pill-select_caret'
				/>
			</button>
			{open && (
				<ul
					id={listId}
					role='listbox'
					aria-label={label}
					className='pill-select_list'>
					{options.map((option, i) => (
						<li
							key={option.value}
							id={`${listId}-${i}`}
							role='option'
							aria-selected={option.value === value}
							className={`pill-select_option${i === active ? ' is-active' : ''}${
								option.value === value ? ' is-selected' : ''
							}${option.group && option.group !== options[i - 1]?.group ? ' group-start' : ''}`}
							data-group={option.group && option.group !== options[i - 1]?.group ? option.group : undefined}
							onMouseEnter={() => setActive(i)}
							onMouseDown={(e) => e.preventDefault()} // keep focus on the button
							onClick={() => pick(option)}>
							{option.label}
						</li>
					))}
				</ul>
			)}
		</div>
	);
};
