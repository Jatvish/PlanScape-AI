import { useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, useProgress } from "@react-three/drei";
import type { FloorPlan, Room } from "../domain/floorPlan";
import { MaterialEnvironment } from "../scene/MaterialEnvironment";
import { RoomSurfaceMesh } from "../scene/RoomSurfaceMesh";
import { FloorFinishLayer } from "./FloorFinishLayer";
import {
  FLOOR_FINISH_DESIGNS,
  LEGACY_FLOOR_DESIGNS,
  allowedFloorLayouts,
  defaultFlooringConfig,
  getFloorFinishDesign,
  parseFlooringConfig,
  readFlooringDimension,
  rotateFlooring,
  type FlooringConfig,
  type FloorFinishState,
} from "./floorFinishTypes";
import {
  formatInteriorMeasurement,
  type InteriorMeasurementUnit,
} from "./interiorMeasurements";

interface Props {
  readonly floorPlan: FloorPlan;
  readonly initialRoomId: string | null;
  readonly onViewRoom: (roomId: string) => void;
  readonly state: FloorFinishState;
  readonly onApply: (
    roomId: string,
    finishId: string,
    config: FlooringConfig,
  ) => void;
  readonly compact: boolean;
  readonly onToggleView: () => void;
}
const categories = [...new Set(FLOOR_FINISH_DESIGNS.map((d) => d.category))];
export function FlooringStudio({
  floorPlan,
  state,
  onApply,
  compact,
  onToggleView,
  initialRoomId,
  onViewRoom,
}: Props) {
  const [roomId, setRoomId] = useState(
    initialRoomId ?? floorPlan.rooms[0]?.id ?? "",
  );
  const room = floorPlan.rooms.find((r) => r.id === roomId);
  const assignment = state.assignments.find((a) => a.roomId === roomId);
  return (
    <div className="flooring-studio">
      <div className="flooring-target">
        <label>
          Room to finish
          <select
            aria-label="Flooring room"
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
          >
            {floorPlan.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            if (!compact) onViewRoom(roomId);
            onToggleView();
          }}
        >
          {compact
            ? "Back to Flooring catalogue"
            : "View scene / apply flooring"}
        </button>
        {compact && (
          <button type="button" onClick={() => onViewRoom(roomId)}>
            Focus selected room
          </button>
        )}
      </div>
      {room ? (
        <FlooringRoomEditor
          key={room.id}
          room={room}
          floorPlan={floorPlan}
          assignment={assignment}
          onApply={onApply}
          compact={compact}
        />
      ) : (
        <p>Add a reviewed room before choosing flooring.</p>
      )}
    </div>
  );
}
function FlooringRoomEditor({
  room,
  floorPlan,
  assignment,
  onApply,
  compact,
}: Omit<Props, "state" | "onToggleView" | "initialRoomId" | "onViewRoom"> & {
  readonly room: Room;
  readonly assignment: FloorFinishState["assignments"][number] | undefined;
}) {
  const [finishId, setFinishId] = useState(assignment?.finishId ?? "default");
  const [config, setConfig] = useState(
    () =>
      assignment?.config ??
      defaultFlooringConfig(assignment?.finishId ?? "default"),
  );
  const [width, setWidth] = useState(() =>
    formatInteriorMeasurement(config.widthMm, config.units),
  );
  const [length, setLength] = useState(() =>
    formatInteriorMeasurement(config.lengthMm, config.units),
  );
  const [category, setCategory] = useState(
    getFloorFinishDesign(finishId).category,
  );
  const design = getFloorFinishDesign(finishId);
  const legacy = LEGACY_FLOOR_DESIGNS.some((entry) => entry.id === finishId);
  const loading = useProgress((progress) => progress.active);
  const failedAssets = useProgress((progress) => progress.errors);
  let error: string | null = null;
  let valid: FlooringConfig | null = null;
  try {
    valid = parseFlooringConfig(
      {
        ...config,
        widthMm: readFlooringDimension(width, config.widthMm, config.units),
        lengthMm: readFlooringDimension(length, config.lengthMm, config.units),
      },
      finishId,
    );
  } catch (e) {
    error = e instanceof Error ? e.message : "Enter valid dimensions.";
  }
  const previewConfig = valid ?? defaultFlooringConfig(finishId);
  const same =
    finishId === (assignment?.finishId ?? "default") &&
    (finishId === "default" ||
      JSON.stringify(valid) ===
        JSON.stringify(assignment?.config ?? defaultFlooringConfig(finishId)));
  function setConfiguration(id: string, c: FlooringConfig) {
    setFinishId(id);
    setConfig(c);
    setWidth(formatInteriorMeasurement(c.widthMm, c.units));
    setLength(formatInteriorMeasurement(c.lengthMm, c.units));
  }
  function choose(id: string) {
    setConfiguration(id, { ...defaultFlooringConfig(id), units: config.units });
  }
  function units(unit: InteriorMeasurementUnit) {
    setConfiguration(finishId, { ...previewConfig, units: unit });
  }
  return (
    <>
      {!compact && (
        <nav className="flooring-categories" aria-label="Flooring materials">
          {categories.map((c) => (
            <button
              key={c}
              aria-pressed={c === category}
              onClick={() => setCategory(c)}
              type="button"
            >
              {c}
            </button>
          ))}
        </nav>
      )}
      <div className="flooring-workbench">
        {!compact && (
          <div className="flooring-visual">
            <FlooringPreview
              room={room}
              floorPlan={floorPlan}
              finishId={finishId}
              config={previewConfig}
            />
            <p>
              <strong>{design.label}</strong> · {room.name} ·{" "}
              {previewConfig.rotation}°
            </p>
            <small>
              Actual room footprint and shared floor renderer. Drag to orbit;
              scroll to inspect. Studio lighting differs from the apartment.
            </small>
          </div>
        )}
        <div className="flooring-controls">
          <div className="flooring-current">
            <span className="eyebrow">Installed in {room.name}</span>
            <strong>
              {getFloorFinishDesign(assignment?.finishId ?? "default").label}
            </strong>
            <small>
              {same
                ? "Preview matches this room."
                : "Preview is not yet applied to this room."}
            </small>
          </div>
        <h4>{design.label}</h4>
        {legacy && <small>This saved legacy finish is preserved unchanged. Choose a new catalogue material to configure its layout and surface finish.</small>}
        {loading && <small role="status">Loading material detail…</small>}
        {design.texture && failedAssets.some(url=>url.includes(`/flooring/${design.texture}/`)) && <p role="alert" className="flooring-error">A flooring texture could not load. A plain fallback is shown; reload to retry.</p>}
          <div className="flooring-fields">
            <label>
              Units
              <select
                aria-label="Flooring units"
                value={config.units}
                onChange={(e) =>
                  units(e.target.value as InteriorMeasurementUnit)
                }
              >
                <option value="mm">Millimetres (mm)</option>
                <option value="ft_in">Feet and inches</option>
              </select>
            </label>
            <label>
              Surface finish
              <select
                aria-label="Flooring surface finish"
                disabled={finishId === "default" || legacy}
                value={config.finish}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    finish: e.target.value as FlooringConfig["finish"],
                  })
                }
              >
                {["matte", "satin", "polished"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {design.layout !== "continuous" && (
              <>
                <label>
                  Unit width
                  <input
                    aria-label="Flooring width"
                    value={width}
                    onChange={(e) => setWidth(e.target.value)}
                    placeholder={config.units === "mm" ? "600" : `3'0"`}
                  />
                </label>
                <label>
                  Unit length
                  <input
                    aria-label="Flooring length"
                    value={length}
                    onChange={(e) => setLength(e.target.value)}
                    placeholder={config.units === "mm" ? "1200" : `6'0"`}
                  />
                </label>
                <label>
                  Layout
                  <select
                    aria-label="Flooring layout"
                    value={config.layout}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        layout: e.target.value as FlooringConfig["layout"],
                      })
                    }
                  >
                    {allowedFloorLayouts(finishId).map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {design.wood ? "Seam" : "Grout"} width (mm)
                  <input
                    aria-label="Flooring grout width"
                    type="number"
                    min="0"
                    max="20"
                    step="0.5"
                    value={config.groutMm}
                    onChange={(e) =>
                      setConfig({ ...config, groutMm: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  {design.wood ? "Seam" : "Grout"} colour
                  <input
                    aria-label="Flooring grout colour"
                    type="color"
                    value={config.groutColor}
                    onChange={(e) =>
                      setConfig({ ...config, groutColor: e.target.value })
                    }
                  />
                </label>
              </>
            )}
          </div>
          {design.layout !== "continuous" && (
            <>
              <div className="flooring-presets" aria-label="Tile size presets">
                {[
                  [3, 3],
                  [3, 6],
                  [2, 4],
                ].map(([w, l]) => (
                  <button
                    key={`${w}-${l}`}
                    type="button"
                    onClick={() =>
                      setConfiguration(finishId, {
                        ...config,
                        widthMm: w * 304.8,
                        lengthMm: l * 304.8,
                      })
                    }
                  >
                    {w} × {l} ft
                  </button>
                ))}
              </div>
              <small>
                Width × length. In feet mode, enter feet and inches, e.g. 3′6″.
                Grain follows each plank’s long axis.
              </small>
              {config.layout === "herringbone" && (
                <small>
                  Herringbone uses a whole length-to-width ratio of 2–12 (e.g.
                  120 × 600 mm).
                </small>
              )}
            </>
          )}
          <button
            type="button"
            disabled={finishId === "default" || legacy}
            onClick={() => setConfig(rotateFlooring(config))}
          >
            Rotate 90° · {config.rotation}°
          </button>
          {design.layout !== "continuous" &&
            previewConfig.widthMm === previewConfig.lengthMm && (
              <small>
                Square grid joints look unchanged after a quarter turn; the
                material orientation still rotates.
              </small>
            )}
          {error && (
            <p role="alert" className="flooring-error">
              {error} Preview shows material defaults until these settings are
              valid.
            </p>
          )}
          <div className="flooring-actions">
            <button
              className="primary-action"
              type="button"
              disabled={!valid || same}
              onClick={() => valid && onApply(room.id, finishId, valid)}
            >
              Apply to {room.name}
            </button>
            <button
              type="button"
              disabled={same}
              onClick={() =>
                setConfiguration(
                  assignment?.finishId ?? "default",
                  assignment?.config ??
                    defaultFlooringConfig(assignment?.finishId ?? "default"),
                )
              }
            >
              Use installed settings
            </button>
          </div>
          <small>
            Only this room’s decorative surface changes. Save project downloads
            a portable backup; applied settings are also saved locally.
          </small>
        </div>
      </div>
      {!compact && (
        <div className="flooring-material-grid" aria-label="Flooring catalogue">
          {FLOOR_FINISH_DESIGNS.filter((d) => d.category === category).map(
            (d) => (
              <button
                type="button"
                key={d.id}
                aria-pressed={finishId === d.id}
                onClick={() => choose(d.id)}
              >
                <span
                  className="flooring-swatch"
                  style={{
                    backgroundColor: d.color,
                    backgroundBlendMode: "multiply",
                    filter: d.id === "wood-light-oak" ? "brightness(1.35)" : undefined,
                    backgroundImage: d.texture
                      ? `url(${import.meta.env.BASE_URL}assets/flooring/${d.texture}/color.jpg)`
                      : undefined,
                  }}
                />
                <strong>{d.label}</strong>
                <small>
                  {d.layout === "continuous"
                    ? "Continuous surface"
                    : `${d.widthMm} × ${d.lengthMm} mm · ${d.layout}`}
                </small>
              </button>
            ),
          )}
        </div>
      )}
    </>
  );
}
function FlooringPreview({
  room,
  floorPlan,
  finishId,
  config,
}: {
  readonly room: Room;
  readonly floorPlan: FloorPlan;
  readonly finishId: string;
  readonly config: FlooringConfig;
}) {
  const bounds = useMemo(() => {
    const xs = room.polygon.map((p) => p[0] / 1000),
      zs = room.polygon.map((p) => p[1] / 1000);
    const minX = Math.min(...xs),
      maxX = Math.max(...xs),
      minZ = Math.min(...zs),
      maxZ = Math.max(...zs);
    return {
      x: (minX + maxX) / 2,
      z: (minZ + maxZ) / 2,
      size: Math.max(maxX - minX, maxZ - minZ),
      y: room.floorElevation / 1000,
    };
  }, [room]);
  const previewPlan = useMemo(
    () => ({ ...floorPlan, rooms: [room] }),
    [floorPlan, room],
  );
  return (
    <div className="flooring-preview" aria-label="Live room flooring preview">
      <Canvas
        frameloop="demand"
        key={room.id}
        dpr={[1, 1.5]}
        camera={{
          position: [
            bounds.x + bounds.size * 0.18,
            bounds.y + bounds.size * 1.05,
            bounds.z + bounds.size * 0.85,
          ],
          fov: 45,
          near: 0.01,
          far: 300,
        }}
      >
        <color attach="background" args={["#24332e"]} />
        <ambientLight intensity={0.8} />
        <directionalLight
          position={[bounds.x + 2, bounds.y + 6, bounds.z - 3]}
          intensity={2}
        />
        <MaterialEnvironment intensity={0.8} />
        <RoomSurfaceMesh
          room={room}
          surface="floor"
          shadowsEnabled={false}
          defaultCeilingHeight={floorPlan.building.defaultCeilingHeight}
        />
        <FloorFinishLayer
          floorPlan={previewPlan}
          state={{
            assignments:
              finishId === "default"
                ? []
                : [{ roomId: room.id, finishId, config }],
          }}
        />
        <OrbitControls
          target={[bounds.x, bounds.y, bounds.z]}
          maxPolarAngle={Math.PI * 0.48}
          minDistance={0.3}
          maxDistance={bounds.size * 4}
        />
      </Canvas>
    </div>
  );
}
