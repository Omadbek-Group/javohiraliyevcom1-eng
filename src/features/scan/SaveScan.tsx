import { useState } from 'react';
import { projectsRepo, useLiveQuery } from '../../core/db';
import { polygonArea } from '../../core/geometry';
import { common, useT } from '../../core/i18n';
import type { RoomScanResult } from '../../core/model';
import { navigate } from '../../core/router';
import { Button, EmptyState, ListGroup, ListItem, Sheet, toast } from '../../core/ui';
import { houseFromRoomScan } from '../studio/convert';
import { addRoomScan } from '../studio/model/roomOps';
import { scanI18n } from './i18n';

interface SaveScanProps {
  /** Builds the room to save, or null (the caller has already explained why). */
  getRoom: () => RoomScanResult | null;
  disabled?: boolean;
}

const totalArea = (rooms: readonly { polygon: RoomScanResult['polygon'] }[]): number =>
  Math.round(rooms.reduce((s, r) => s + polygonArea(r.polygon), 0) * 10) / 10;

/** "Open in 3D Studio" (new project) + "Add to an existing project" (multi-room plans). */
export function SaveScanActions({ getRoom, disabled }: SaveScanProps) {
  const t = useT(scanI18n);
  const tc = useT(common);
  const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState<RoomScanResult | null>(null);
  const { data } = useLiveQuery(() => projectsRepo.findAll(), [projectsRepo]);
  const projects = (data ?? []).filter((p) => !p.archived && p.house).sort((a, b) => b.updatedAt - a.updatedAt);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tc('error.generic'));
    } finally {
      setBusy(false);
    }
  };
  const saveNew = () => {
    const r = getRoom();
    if (!r) return;
    void run(async () => {
      const house = houseFromRoomScan(r);
      const project = await projectsRepo.create({ name: t('projectName'), type: 'apartment', status: 'planning', archived: false, totalArea: totalArea(house.rooms), floorsCount: 1, house });
      navigate('studioEditor', { projectId: project.id });
    });
  };
  const addTo = (projectId: string) => {
    const project = projects.find((p) => p.id === projectId);
    if (!room || !project?.house) return;
    const r = room;
    setRoom(null);
    void run(async () => {
      const { house, placement } = addRoomScan(project.house!, r);
      await projectsRepo.update(projectId, { house, totalArea: totalArea(house.rooms) });
      toast.success(t(placement === 'door' ? 'joinedByDoor' : 'placedBeside'));
      navigate('studioEditor', { projectId });
    });
  };

  return (
    <>
      <Button block icon="cube" loading={busy} disabled={disabled} onClick={saveNew}>{t('openStudio')}</Button>
      <Button block variant="outline" icon="plus" disabled={disabled || busy} onClick={() => setRoom(getRoom())}>{t('addToProject')}</Button>
      <Sheet open={room !== null} onClose={() => setRoom(null)} title={t('pickProject')} height="auto">
        <ListGroup>
          {projects.length === 0 ? <EmptyState compact icon="cube" title={t('noProjects')} />
            : projects.map((p) => <ListItem key={p.id} icon="cube" title={p.name} chevron onPress={() => addTo(p.id)} />)}
        </ListGroup>
      </Sheet>
    </>
  );
}
