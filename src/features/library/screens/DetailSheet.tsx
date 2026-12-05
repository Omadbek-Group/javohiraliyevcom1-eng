import type { ReactNode } from 'react';
import { Badge, Button, Sheet } from '../../../core/ui';
import type { FurnitureCatalogItem, MaterialCatalogItem } from '../types';
import { PreviewCanvas } from './PreviewCanvas';
import { useLibraryText } from './text';

export type Selection = { kind: 'furniture'; item: FurnitureCatalogItem } | { kind: 'material'; item: MaterialCatalogItem };

interface Props {
  selection: Selection | null;
  open: boolean;
  onClose: () => void;
  onAdd: (s: Selection) => void;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="lib-detail__row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function FurnitureInfo({ item }: { item: FurnitureCatalogItem }) {
  const { t, key, length } = useLibraryText();
  const w = length(item.size.w);
  const dims = t('detail.dims', { w: w.value, d: length(item.size.d).value, h: length(item.size.h).value, unit: w.unit });
  return (
    <dl className="lib-detail__list">
      <Row label={t('detail.category')}>{key(`categories.${item.category}`)}</Row>
      <Row label={t('detail.size')}>
        <span className="num">{dims}</span>
      </Row>
      {item.mountHeight != null && (
        <Row label={t('detail.mountHeight')}>
          <span className="num">{`${length(item.mountHeight).value} ${length(item.mountHeight).unit}`}</span>
        </Row>
      )}
      {(item.wallMounted || item.outdoor || item.ceilingMounted) && (
        <div className="row row--wrap lib-detail__badges">
          {item.wallMounted && <Badge icon="wall">{t('detail.wallMounted')}</Badge>}
          {item.ceilingMounted && <Badge icon="ceiling">{t('detail.ceilingMounted')}</Badge>}
          {item.outdoor && <Badge icon="yard" tone="success">{t('detail.outdoor')}</Badge>}
        </div>
      )}
    </dl>
  );
}

function MaterialInfo({ item }: { item: MaterialCatalogItem }) {
  const { t, key, length } = useLibraryText();
  const rep = length(item.tileSizeM);
  return (
    <dl className="lib-detail__list">
      <Row label={t('detail.kind')}>{key(`kinds.${item.kind}`)}</Row>
      <Row label={t('detail.repeat')}>
        <span className="num">{`${rep.value} ${rep.unit}`}</span>
      </Row>
      <Row label={t('detail.surfaces')}>
        <span className="row row--wrap lib-detail__badges">
          {item.surfaces.map((s) => (
            <Badge key={s}>{key(`surfaces.${s}`)}</Badge>
          ))}
        </span>
      </Row>
    </dl>
  );
}

/** Item detail: live 3D preview, real dimensions and the "add / apply to project" action. */
export function DetailSheet({ selection, open, onClose, onAdd }: Props) {
  const { t, key } = useLibraryText();
  const name = selection ? key(selection.item.nameKey) : '';
  // every surface maps to a whole-house slot or (ground) to the project's yard areas, so every item can be applied
  const footer = selection ? (
    <Button block size="lg" icon={selection.kind === 'furniture' ? 'plus' : 'check'} haptic="medium" onClick={() => onAdd(selection)}>
      {selection.kind === 'furniture' ? t('actions.addToProject') : t('actions.applyToProject')}
    </Button>
  ) : undefined;

  return (
    <Sheet open={open && selection !== null} onClose={onClose} title={name} footer={footer} height="full">
      {selection && (
        <div className="stack lib-detail">
          <PreviewCanvas key={`${selection.kind}:${selection.item.id}`} target={{ kind: selection.kind, id: selection.item.id }} label={name} />
          {selection.kind === 'furniture' ? <FurnitureInfo item={selection.item} /> : <MaterialInfo item={selection.item} />}
        </div>
      )}
    </Sheet>
  );
}
