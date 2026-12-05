import { useEffect, useState } from 'react';
import { useFormat } from '../../../core/format';
import { polygonArea } from '../../../core/geometry';
import { common, useT } from '../../../core/i18n';
import type { HouseModel, Room } from '../../../core/model';
import { Chip, EmptyState, ListGroup, ListItem, Segmented, Sheet } from '../../../core/ui';
import { tourI18n } from '../i18n';
import { floorLabel, roomLabel } from '../floorLabel';
import { sortedFloors } from '../lib/navigation';

interface RoomsSheetProps {
  open: boolean;
  onClose: () => void;
  house: HouseModel;
  currentFloorId: string;
  currentRoomId: string | null;
  onJump: (room: Room) => void;
}

/** Quick jump: floors switcher + room list of the selected floor. */
export function RoomsSheet({ open, onClose, house, currentFloorId, currentRoomId, onJump }: RoomsSheetProps) {
  const t = useT(tourI18n);
  const tc = useT(common);
  const f = useFormat();
  const floors = sortedFloors(house);
  const [floorId, setFloorId] = useState(currentFloorId);
  useEffect(() => {
    if (open) setFloorId(currentFloorId);
  }, [open, currentFloorId]);
  const shownFloor = floors.some((x) => x.id === floorId) ? floorId : currentFloorId;
  const rooms = house.rooms.filter((r) => r.floorId === shownFloor && r.polygon.length >= 3);

  return (
    <Sheet open={open} onClose={onClose} title={t('rooms.title')}>
      <div className="stack">
        {floors.length > 1 && floors.length <= 4 && (
          <Segmented
            label={t('rooms.floors')}
            block
            value={shownFloor}
            onChange={setFloorId}
            options={floors.map((fl) => ({ value: fl.id, label: floorLabel(t, fl) }))}
          />
        )}
        {floors.length > 4 && (
          <div className="row row--wrap">
            {floors.map((fl) => (
              <Chip key={fl.id} label={floorLabel(t, fl)} selected={fl.id === shownFloor} onPress={() => setFloorId(fl.id)} />
            ))}
          </div>
        )}
        {rooms.length === 0 ? (
          <EmptyState compact icon="room" title={t('rooms.empty')} />
        ) : (
          <ListGroup>
            {rooms.map((r) => (
              <ListItem
                key={r.id}
                icon="room"
                title={roomLabel(t, house, r)}
                subtitle={`${f.number(polygonArea(r.polygon), 1)} ${tc('unit.m2')}`}
                trailing={r.id === currentRoomId ? <span className="tour-dot" aria-hidden="true" /> : undefined}
                chevron
                onPress={() => onJump(r)}
              />
            ))}
          </ListGroup>
        )}
      </div>
    </Sheet>
  );
}
