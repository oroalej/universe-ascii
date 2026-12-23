import { Canvas } from '@react-three/fiber';
import { useState } from 'react';
import { FIELD_OF_VIEW } from '@/app/CameraRig.ts';
import { bodies } from '@/core/bodies/index.ts';
import { cometActivity, type CometId } from '@/core/physics/cometTails.ts';
import { AsciiRenderer } from '@/scene/AsciiRenderer.tsx';
import { AsteroidCloud } from '@/scene/AsteroidCloud.tsx';
import { Auroras } from '@/scene/Auroras.tsx';
import { BodyMesh } from '@/scene/BodyMesh.tsx';
import { CometTail } from '@/scene/CometTail.tsx';
import { CosmicWeb } from '@/scene/CosmicWeb.tsx';
import { DrapedFields } from '@/scene/DrapedFields.tsx';
import { EclipseShadow } from '@/scene/EclipseShadow.tsx';
import { Eruptions } from '@/scene/Eruptions.tsx';
import { FieldLines } from '@/scene/FieldLines.tsx';
import { Galaxies } from '@/scene/Galaxies.tsx';
import { GalaxyView } from '@/scene/GalaxyView.tsx';
import { LabelProjector } from '@/scene/LabelProjector.tsx';
import { LandingMarks } from '@/scene/LandingMarks.tsx';
import { Merger } from '@/scene/Merger.tsx';
import { MeteorStreams } from '@/scene/MeteorStreams.tsx';
import { Meteors } from '@/scene/Meteors.tsx';
import { MoonPlumes } from '@/scene/MoonPlumes.tsx';
import { MotionTrails } from '@/scene/MotionTrails.tsx';
import { Nearby } from '@/scene/Nearby.tsx';
import { Nebulae } from '@/scene/Nebulae.tsx';
import { OneByOne } from '@/scene/OneByOne.tsx';
import { OrbitLine } from '@/scene/OrbitLine.tsx';
import { ProbeLine } from '@/scene/ProbeLine.tsx';
import { SagittariusA } from '@/scene/SagittariusA.tsx';
import { SimulationDriver } from '@/scene/SimulationDriver.tsx';
import { SizeLine } from '@/scene/SizeLine.tsx';
import { Sky } from '@/scene/Sky.tsx';
import { SolarSpiral } from '@/scene/SolarSpiral.tsx';
import { SpacecraftMesh } from '@/scene/SpacecraftMesh.tsx';
import { StarMap } from '@/scene/StarMap.tsx';
import { StarSystem } from '@/scene/StarSystem.tsx';
import { StarLife } from '@/scene/StarLife.tsx';
import { SunMesh } from '@/scene/SunMesh.tsx';
import { WindBoundaries } from '@/scene/WindBoundaries.tsx';
import { Winds } from '@/scene/Winds.tsx';

/** Kilometres. The logarithmic depth buffer covers this whole range evenly. */
const NEAR = 1e-3;
const FAR = 1e13;
const orbiting = bodies.filter((body) => body.id !== 'sun');
const natural = orbiting.filter((body) => body.kind !== 'spacecraft');
const spacecraft = orbiting.filter((body) => body.kind === 'spacecraft');
/** These go out of the solar system, or in loops around a point in space, instead of an ellipse. */
const wayward = spacecraft.filter(
  ({ spacecraft: details }) => details?.realm === 'outbound' || details?.lagrangePoint,
);
const elliptic = orbiting.filter((body) => !wayward.includes(body));
const comets = Object.keys(cometActivity) as CometId[];

interface UniverseProps {
  onReady: () => void;
  onError: (error: unknown) => void;
}

export function Universe({ onReady, onError }: UniverseProps) {
  // A link to a certain view may need anything for its first picture.
  const [elsewhere] = useState(() => window.location.hash.length > 1);
  return (
    <Canvas
      flat
      linear
      dpr={[1, 2]}
      camera={{ fov: FIELD_OF_VIEW, near: NEAR, far: FAR, position: [0, 0, 0] }}
      gl={{ antialias: false, logarithmicDepthBuffer: true, powerPreference: 'high-performance' }}
    >
      <SimulationDriver />
      <Sky />
      <Nearby>
        <SunMesh />
        {natural.map(({ id }) => (
          <BodyMesh key={id} id={id} />
        ))}
        {spacecraft.map(({ id }) => (
          <SpacecraftMesh key={id} id={id} />
        ))}
        {elliptic.map(({ id }) => (
          <OrbitLine key={id} id={id} />
        ))}
        {wayward.map(({ id }) => (
          <ProbeLine key={id} id={id} />
        ))}
        {comets.map((id) => (
          <CometTail key={id} id={id} />
        ))}
        <AsteroidCloud />
        <MotionTrails />
        <OneByOne atOnce={elsewhere}>
          <EclipseShadow />
          <LandingMarks />
          <Auroras />
          <MeteorStreams />
          <Meteors />
          <MoonPlumes />
          <Eruptions />
          <FieldLines />
          <DrapedFields />
          <SolarSpiral />
          <WindBoundaries />
          <Winds />
        </OneByOne>
      </Nearby>
      <OneByOne atOnce={elsewhere}>
        <StarLife />
        <StarSystem />
        <StarMap />
        <SizeLine />
        <CosmicWeb />
        <Galaxies />
        <GalaxyView />
        <Nebulae />
        <SagittariusA />
        <Merger />
      </OneByOne>
      <LabelProjector />
      <AsciiRenderer onReady={onReady} onError={onError} />
    </Canvas>
  );
}
