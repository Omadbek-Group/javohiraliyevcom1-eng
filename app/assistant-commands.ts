import {estimate, rectangle, suggestPlan} from './domain.mjs';
import {floorCount, wallSegments} from './house-model.mjs';
import {fmt, id, type Plan} from './shared';

export type PlanCommand =
  | {kind: 'balcony'; floor: number}
  | {kind: 'window'; floor?: number}
  | {kind: 'furniture'; text: string};

export type AssistantCommand =
  | PlanCommand
  | {kind: 'open'; page: number}
  | {kind: 'area'; width: number; depth: number}
  | {kind: 'estimate'}
  | {kind: 'area-cost'; width: number; depth: number; rate: number; labor: number}
  | {kind: 'create'; floors: number; width: number; depth: number}
  | {kind: 'clarify'; message: string};

const floorNames = ['birinchi', 'ikkinchi', 'uchinchi', 'tortinchi', 'beshinchi'];
const dimensionPattern = /(-?\d+(?:[.,]\d+)?)\s*(?:metr\s*)?(?:×|x|ga)\s*(-?\d+(?:[.,]\d+)?)/u;

export function readAssistantCommand(input: string): AssistantCommand | null {
  const text = input.toLowerCase().replace(/[‘’ʻʼ'`]/g, '').replace(/[.!?]+$/, '').trim();
  const size = text.match(dimensionPattern);
  const width = size ? Number(size[1].replace(',', '.')) : 12;
  const depth = size ? Number(size[2].replace(',', '.')) : 8;
  const numericFloor = text.match(/\b(\d+)[ -]*qavat/);
  const namedFloor = floorNames.findIndex(name => text.includes(`${name} qavat`));
  const floor = numericFloor ? Number(numericFloor[1]) : namedFloor >= 0 ? namedFloor + 1 : undefined;

  if (/^(?:uy dizayni(?:ni)?|uy muharriri(?:ni)?) (?:bolimini |sahifasini )?och$/.test(text)) return {kind: 'open', page: 3};
  if (/^(?:materiallarni sanash|sanoq|kamera 2)(?:ni)? (?:bolimini |sahifasini )?och$/.test(text)) return {kind: 'open', page: 2};
  if (/^(?:olchov|olchash|kamera 1)(?:ni)? (?:bolimini |sahifasini )?och$/.test(text)) return {kind: 'open', page: 1};
  if (/^(?:smeta|kalkulyator)(?:ni)? (?:bolimini |sahifasini )?och$/.test(text)) return {kind: 'open', page: 4};
  if (/^mebel dokonini och$/.test(text)) return {kind: 'open', page: 9};
  if (/\bsmeta(?:ni)?\b/.test(text) && /hisobla|narx/.test(text)) {
    const rate = text.match(/\bbirlik narxi\s+([\d ]+)\s*som/);
    const labor = text.match(/\bish haqi\s+([\d ]+)\s*som/);
    const money = (match: RegExpMatchArray | null) => Number(match?.[1].replace(/\s/g, '') ?? 0);
    const unitPrice = money(rate);
    const wage = money(labor);
    if (size && unitPrice > 0 && unitPrice <= 1e9 && wage <= 1e12 && (!text.includes('ish haqi') || labor) && Math.min(width, depth) > 0 && Math.max(width, depth) <= 10000) {
      return {kind: 'area-cost', width, depth, rate: unitPrice, labor: wage};
    }
    return {kind: 'estimate'};
  }
  if (size && /\b(?:maydon\w*|yuza\w*|perimetr\w*)\b/.test(text) && /hisobla|qancha|necha/.test(text)) {
    if (![width, depth].every(value => value > 0 && value <= 10000)) return {kind: 'clarify', message: 'Uzunlik va kenglikni musbat metr birligida kiriting.'};
    return {kind: 'area', width, depth};
  }
  if (/qavatli.*uy (?:yarat|qur)(?:ib ber)?$/.test(text)) {
    if (!floor || floor > 20 || Math.min(width, depth) < 4 || Math.max(width, depth) > 198) {
      return {kind: 'clarify', message: '1–20 qavat va kamida 4 × 4 m o‘lcham kiriting.'};
    }
    return {kind: 'create', floors: floor, width, depth};
  }
  if (/\bbalkon\b/.test(text) && /\b(?:qosh|joylashtir|qoy)\b/.test(text)) {
    return floor ? {kind: 'balcony', floor: floor - 1} : {kind: 'clarify', message: 'Balkonni qaysi qavatga qo‘shay? Masalan, «Ikkinchi qavatga balkon qo‘sh».'};
  }
  if (/\bderaza\b/.test(text) && /\b(?:qosh|qoy|joylashtir)\b/.test(text)) {
    return /\bold\b/.test(text) && /katta/.test(text)
      ? {kind: 'window', floor: floor === undefined ? undefined : floor - 1}
      : {kind: 'clarify', message: 'Deraza uchun qavat va devorni ayting. Masalan, «Old devorga katta deraza qo‘y».'};
  }
  if (/\b(?:divan|karavot|shkaf|stol|stul)\b/.test(text) && /\b(?:qoy|joylashtir|qosh)\b/.test(text)) return {kind: 'furniture', text: input};
  return null;
}

export function answerArea(width: number, depth: number) {
  const {area, perimeter} = rectangle(width, depth);
  return `${fmt(width)} × ${fmt(depth)} m. Maydon ${fmt(area)} m², perimetr ${fmt(perimeter)} m.`;
}

export function answerAreaCost(command: Extract<AssistantCommand, {kind: 'area-cost'}>) {
  const {width, depth, rate, labor} = command;
  const {quantity, materials, total} = estimate('area', width, depth, 1, 1, 0, rate, 0, labor);
  return `${fmt(quantity)} m² × ${fmt(rate)} so‘m = ${fmt(materials)} so‘m material. Ish haqi ${fmt(labor)} so‘m. Jami ${fmt(total)} so‘m.`;
}

export function createHouse(command: Extract<AssistantCommand, {kind: 'create'}>): Plan {
  const base = suggestPlan(`${command.width} × ${command.depth} metr, 3 xona`) as Plan;
  return {...base, floors: command.floors, style: 'Modern', roof: true, roofShape: 'flat'};
}

export function architecturalAddition(plan: Plan, command: Exclude<PlanCommand, {kind: 'furniture'}>, currentFloor: number) {
  const floor = command.floor ?? currentFloor;
  if (floor < 0 || floor >= floorCount(plan)) throw new Error(`Loyihada ${floor + 1}-qavat yo‘q. Avval shu qavatni yarating.`);
  if (command.kind === 'balcony') {
    const w = Math.min(3, plan.width);
    const d = Math.min(1.5, plan.depth);
    const x = (plan.width - w) / 2;
    const y = plan.depth - d;
    if (plan.elements.some(element => element.type === 'Balkon' && (element.floor ?? 0) === floor && element.x < x + w && element.x + element.w > x && element.y < y + d && element.y + element.d > y)) {
      throw new Error('Qavatning shu tomonida balkon mavjud. Boshqa joyni 2D rejadan tanlang.');
    }
    return {id: id(), type: 'Balkon', floor, x, y, w, d};
  }
  const walls = wallSegments(plan).filter(wall => wall.floor === floor && wall.w >= 1.8 && wall.w > wall.d && Math.abs(wall.z + wall.d - plan.depth) < .03);
  if (walls.length !== 1) throw new Error('Old devor aniq topilmadi. Shu qavatda bitta old devor bo‘lishi kerak.');
  const wall = walls[0];
  const w = Math.min(2.6, wall.w - .2);
  const x = wall.x + (wall.w - w) / 2;
  if (plan.elements.some(element => ['Eshik', 'Deraza', 'Panoramali oyna'].includes(element.type) && (element.floor ?? 0) === floor && element.x < x + w && element.x + element.w > x && element.y < wall.z + wall.d && element.y + element.d > wall.z)) {
    throw new Error('Bu joyda eshik yoki deraza mavjud. Rejadan boshqa joyni tanlang.');
  }
  return {id: id(), type: 'Panoramali oyna', floor, x, y: wall.z, w, d: wall.d, sill: .2, height: Math.min(2.4, wall.height - .2)};
}
