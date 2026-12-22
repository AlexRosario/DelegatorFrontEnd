/*
 * Share images for the dashboard, drawn on a canvas in the browser. Nothing is uploaded: the reader
 * previews the PNG and then shares or saves it themselves. Delegator never publishes an individual's
 * votes (docs/privacy-plan.md), so the images carry counts and alignment only, never a bill-by-bill
 * list of how the reader voted.
 *
 * Drawn by hand instead of screenshotting the DOM: rep photos come from other sites and would taint
 * the canvas, and a fixed layout reads better in a feed than a cropped screen.
 */

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const SITE = 'delegatorus.org';

type Theme = { bg: string; surface: string; ink: string; muted: string; rule: string; red: string };

// The live theme's colors, so a dark-mode reader shares a dark image.
const readTheme = (): Theme => {
	const css = getComputedStyle(document.documentElement);
	const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
	return {
		bg: v('--bg', '#f3f8f2'),
		surface: v('--surface', '#fffefb'),
		ink: v('--ink', '#1a1a1a'),
		muted: v('--ink-muted', '#5b5b5b'),
		rule: v('--ink-rule', '#d0d0d0'),
		red: v('--red', '#c62828'),
	};
};

const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
	ctx.beginPath();
	ctx.roundRect(x, y, w, h, r);
};

/** Draws text wrapped to `maxWidth`; returns the y below the last line. */
const wrap = (
	ctx: CanvasRenderingContext2D,
	text: string,
	x: number,
	y: number,
	maxWidth: number,
	lineHeight: number,
) => {
	const words = text.split(/\s+/);
	let line = '';
	for (const word of words) {
		const next = line ? `${line} ${word}` : word;
		if (ctx.measureText(next).width > maxWidth && line) {
			ctx.fillText(line, x, y);
			line = word;
			y += lineHeight;
		} else {
			line = next;
		}
	}
	if (line) ctx.fillText(line, x, y);
	return y + lineHeight;
};

const footer = (ctx: CanvasRenderingContext2D, t: Theme, w: number, h: number) => {
	ctx.fillStyle = t.ink;
	ctx.font = `900 40px ${SERIF}`;
	ctx.textBaseline = 'alphabetic';
	ctx.fillText('Delegator', 80, h - 80);
	ctx.fillStyle = t.muted;
	ctx.font = `500 30px ${SANS}`;
	const width = ctx.measureText(SITE).width;
	ctx.fillText(SITE, w - 80 - width, h - 82);
};

const canvasOf = (w: number, h: number) => {
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Canvas is not available');
	return { canvas, ctx };
};

const toBlob = (canvas: HTMLCanvasElement) =>
	new Promise<Blob>((resolve, reject) =>
		canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not make the image'))), 'image/png'),
	);

export type ShareCard = { kicker: string; count: number; label: string };

/** One card, square: kicker ("This week"), the big number and what it counts. */
export const drawCardImage = async (card: ShareCard) => {
	const W = 1080;
	const t = readTheme();
	const { canvas, ctx } = canvasOf(W, W);
	await document.fonts?.ready;

	ctx.fillStyle = t.surface;
	ctx.fillRect(0, 0, W, W);

	ctx.fillStyle = t.bg;
	roundRect(ctx, 60, 60, W - 120, W - 260, 48);
	ctx.fill();

	ctx.fillStyle = t.muted;
	ctx.font = `800 34px ${SANS}`;
	ctx.fillText(card.kicker.toUpperCase(), 130, 170);

	ctx.fillStyle = t.ink;
	ctx.font = `900 300px ${SERIF}`;
	ctx.fillText(String(card.count), 120, 520);

	ctx.font = `700 64px ${SERIF}`;
	wrap(ctx, card.label, 130, 640, W - 260, 78);

	footer(ctx, t, W, W);
	return toBlob(canvas);
};

export type ShareSnapshot = {
	wins: { count: number; label: string }[];
	/** Topics and subjects the reader keeps tabs on, shown as chips under "On my radar". */
	radar: string[];
	/** A quiet line when there's nothing on the radar ("Following 12 bills"). */
	extra?: string;
};

/** Pills laid out left to right, wrapping; whole items only. Returns each pill's box. */
export const layoutChips = (
	widths: number[],
	x0: number,
	maxX: number,
	maxLines: number,
	moreWidth: (rest: number) => number,
	gap = 14,
) => {
	const placed: { i: number; x: number; line: number; w: number }[] = [];
	let x = x0;
	let line = 0;
	for (let i = 0; i < widths.length; i++) {
		if (x + widths[i] > maxX && x > x0) {
			line += 1;
			x = x0;
		}
		if (line >= maxLines) break;
		placed.push({ i, x, line, w: widths[i] });
		x += widths[i] + gap;
	}
	if (placed.length === widths.length) return { placed, more: null };
	// Some didn't fit: drop pills from the end until "+N more" fits on the last line.
	for (;;) {
		const last = placed[placed.length - 1];
		const rest = widths.length - placed.length;
		const w = moreWidth(rest);
		const mx = last ? last.x + last.w + gap : x0;
		const line = last ? last.line : 0;
		if (!last || mx + w <= maxX) return { placed, more: { x: mx, line, w, rest } };
		placed.pop();
	}
};

const drawChips = (
	ctx: CanvasRenderingContext2D,
	t: Theme,
	items: string[],
	x0: number,
	y0: number,
	maxX: number,
	maxY: number,
) => {
	const h = 64;
	const gap = 14;
	const padX = 28;
	ctx.font = `600 32px ${SANS}`;
	// Subject labels can run to 60 characters; keep every pill well inside one line.
	items = items.map((text) => (text.length > 30 ? `${text.slice(0, 29).trimEnd()}…` : text));
	const widthOf = (text: string) => ctx.measureText(text).width + padX * 2;
	const maxLines = Math.max(1, Math.floor((maxY - y0 + gap) / (h + gap)));
	const { placed, more } = layoutChips(items.map(widthOf), x0, maxX, maxLines, (rest) => widthOf(`+${rest} more`), gap);
	for (const p of placed) drawPill(ctx, t, items[p.i], p.x, y0 + p.line * (h + gap), p.w, h, padX, false);
	if (more) drawPill(ctx, t, `+${more.rest} more`, more.x, y0 + more.line * (h + gap), more.w, h, padX, true);
};

const drawPill = (
	ctx: CanvasRenderingContext2D,
	t: Theme,
	text: string,
	x: number,
	y: number,
	w: number,
	h: number,
	padX: number,
	quiet: boolean,
) => {
	ctx.fillStyle = quiet ? t.surface : t.bg;
	roundRect(ctx, x, y, w, h, h / 2);
	ctx.fill();
	ctx.strokeStyle = t.rule;
	ctx.lineWidth = 2;
	ctx.stroke();
	ctx.fillStyle = quiet ? t.muted : t.ink;
	ctx.fillText(text, x + padX, y + 43);
};

/*
 * The week at a glance, portrait for phones: the reader's wins, two per row, then what's on their
 * radar (their topics and subject cards). No rep scores: alignment next to named reps hints at how
 * someone leans, and this image is about what they did and what they care about.
 */
export const drawDashboardImage = async (snap: ShareSnapshot) => {
	const W = 1080;
	const H = 1350;
	const t = readTheme();
	const { canvas, ctx } = canvasOf(W, H);
	await document.fonts?.ready;

	ctx.fillStyle = t.surface;
	ctx.fillRect(0, 0, W, H);

	ctx.fillStyle = t.ink;
	ctx.font = `900 76px ${SERIF}`;
	ctx.fillText('My week in Congress', 80, 150);
	ctx.fillStyle = t.muted;
	ctx.font = `500 34px ${SANS}`;
	ctx.fillText('What I did on Delegator in the past 7 days', 80, 205);

	const wins = snap.wins.slice(0, 6);
	const gap = 28;
	const tileW = (W - 160 - gap) / 2;
	// Fewer wins, taller tiles; more wins, shorter ones, so the radar always has room below.
	const tileH = wins.length <= 2 ? 400 : wins.length <= 4 ? 290 : 230;
	const size =
		tileH >= 400
			? { count: 190, countY: 210, labelY: 290 }
			: tileH >= 290
				? { count: 140, countY: 155, labelY: 215 }
				: { count: 110, countY: 120, labelY: 172 };
	let y = 260;
	if (wins.length === 0) {
		ctx.fillStyle = t.muted;
		ctx.font = `500 40px ${SANS}`;
		ctx.fillText('A fresh week, just getting started.', 80, y + 60);
		y += 120;
	} else {
		wins.forEach((win, i) => {
			const x = 80 + (i % 2) * (tileW + gap);
			const ty = y + Math.floor(i / 2) * (tileH + gap);
			ctx.fillStyle = t.bg;
			roundRect(ctx, x, ty, tileW, tileH, 32);
			ctx.fill();
			ctx.fillStyle = t.ink;
			ctx.font = `900 ${size.count}px ${SERIF}`;
			ctx.fillText(String(win.count), x + 36, ty + size.countY);
			ctx.font = `600 36px ${SANS}`;
			wrap(ctx, win.label, x + 36, ty + size.labelY, tileW - 72, 44);
		});
		y += Math.ceil(wins.length / 2) * (tileH + gap) + 24;
	}

	const bottom = H - 150; // above the footer
	if (snap.radar.length > 0 && y + 140 < bottom) {
		ctx.fillStyle = t.ink;
		ctx.font = `800 30px ${SANS}`;
		ctx.fillText('ON MY RADAR', 80, y + 40);
		drawChips(ctx, t, snap.radar, 80, y + 70, W - 80, bottom);
	} else if (snap.extra && y + 60 < bottom) {
		ctx.fillStyle = t.muted;
		ctx.font = `500 36px ${SANS}`;
		ctx.fillText(snap.extra, 80, y + 40);
	}

	footer(ctx, t, W, H);
	return toBlob(canvas);
};
