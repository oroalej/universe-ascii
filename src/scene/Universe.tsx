import { Canvas } from '@react-three/fiber';
import { useState } from 'react';
import { FIELD_OF_VIEW } from '@/app/CameraRig.ts';
import { bodies } from '@/core/bodies/index.ts';
import { isVisitor } from '@/core/visitors/index.ts';
import { cometActivity, type CometId } from '@/core/physics/cometTails.ts';
import { AsciiRenderer } from '@/scene/AsciiRenderer.tsx';
import { Apophis } from '@/scene/Apophis.ts';
import { VoyageWays } from '@/scene/VoyageWays.ts';
import { AsteroidCloud } from '@/scene/AsteroidCloud.ts';
import { Auroras } from '@/scene/Auroras.ts';
import { BirthdayWays } from '@/scene/BirthdayWays.ts';
import { BodyMesh } from '@/scene/BodyMesh.ts';
import { CollisionScales } from '@/scene/collisions/CollisionScales.ts';
import { CometCrash } from '@/scene/collisions/CometCrash.ts';
import { DartCrash } from '@/scene/collisions/DartCrash.ts';
import { CometJets } from '@/scene/CometJets.ts';
import { CometTail } from '@/scene/CometTail.ts';
import { CosmicWeb } from '@/scene/CosmicWeb.ts';
import { DrapedFields } from '@/scene/DrapedFields.ts';
import { EclipseShadow } from '@/scene/EclipseShadow.ts';
import { Eruptions } from '@/scene/Eruptions.ts';
import { Fall } from '@/scene/Fall.ts';
import { FieldLines } from '@/scene/FieldLines.ts';
import { Galaxies } from '@/scene/Galaxies.ts';
import { GalacticCore } from '@/scene/GalacticCore.ts';
import { GalacticHalo } from '@/scene/GalacticHalo.ts';
import { MiniSpiral } from '@/scene/MiniSpiral.ts';
import { NearGas } from '@/scene/NearGas.ts';
import { GalaxyView } from '@/scene/GalaxyView.ts';
import { Kilonova } from '@/scene/Kilonova.ts';
import { LabelProjector } from '@/scene/labels/LabelProjector.tsx';
import { LagrangeMap } from '@/scene/LagrangeMap.ts';
import { LandingMarks } from '@/scene/LandingMarks.ts';
import { Meeting } from '@/scene/Meeting.ts';
import { Merger } from '@/scene/Merger.ts';
import { MeteorStreams } from '@/scene/MeteorStreams.ts';
import { Meteors } from '@/scene/Meteors.ts';
import { MoonPlumes } from '@/scene/MoonPlumes.ts';
import { MissionAir } from '@/scene/MissionAir.ts';
import { MissionHalo } from '@/scene/MissionHalo.ts';
import { MissionCraft } from '@/scene/MissionCraft.ts';
import { MissionSmoke } from '@/scene/MissionSmoke.ts';
import { MissionPath } from '@/scene/MissionPath.ts';
import { Layer } from '@/scene/parts/Layer.tsx';
import { MotionTrails } from '@/scene/MotionTrails.ts';
import { Nearby } from '@/scene/Nearby.tsx';
import { Nebulae } from '@/scene/Nebulae.ts';
import { OneByOne } from '@/scene/OneByOne.tsx';
import { OrbitLine } from '@/scene/OrbitLine.ts';
import { ProbeLine } from '@/scene/ProbeLine.ts';
import { TripLines } from '@/scene/TripLines.ts';
import { TripMachine } from '@/scene/TripMachine.ts';
import { RadiationBelts } from '@/scene/RadiationBelts.ts';
import { RadioWaves } from '@/scene/RadioWaves.ts';
import { ReachFront } from '@/scene/ReachFront.ts';
import { SagittariusA } from '@/scene/SagittariusA.ts';
import { SimulationDriver } from '@/scene/SimulationDriver.tsx';
import { SizeLine } from '@/scene/SizeLine.ts';
import { Sky } from '@/scene/Sky.ts';
import { SolarSpiral } from '@/scene/SolarSpiral.ts';
import { SpacecraftMesh } from '@/scene/SpacecraftMesh.ts';
import { MoonStory } from '@/scene/MoonStory.ts';
import { StarMap } from '@/scene/StarMap.ts';
import { StarSystem } from '@/scene/StarSystem.ts';
import { StarLife } from '@/scene/StarLife.ts';
import { EarthPast } from '@/scene/EarthPast.ts';
import { TornMoon } from '@/scene/TornMoon.ts';
import { TornStar } from '@/scene/TornStar.ts';
import { SunMesh } from '@/scene/SunMesh.ts';
import { VisitorMap } from '@/scene/VisitorMap.ts';
import { WindBoundaries } from '@/scene/WindBoundaries.ts';
import { Winds } from '@/scene/Winds.ts';

/** Kilometres. The logarithmic depth buffer covers this whole range evenly. */
const NEAR = 1e-3;
const FAR = 1e13;
const orbiting = bodies.filter((body) => body.id !== 'sun');
const natural = orbiting.filter((body) => body.kind !== 'spacecraft');
const spacecraft = orbiting.filter((body) => body.kind === 'spacecraft');
/** These pass by or go out of the solar system, or loop around a point in space, instead of an ellipse. */
const wayward = orbiting.filter(
  ({ id, spacecraft: details }) =>
    isVisitor(id) || details?.realm === 'outbound' || details?.lagrangePoint,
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
      <Layer of={Sky} />
      <Nearby>
        <Layer of={SunMesh} />
        {natural.map(({ id }) => (
          <Layer key={id} of={BodyMesh} id={id} />
        ))}
        {spacecraft.map(({ id }) => (
          <Layer key={id} of={SpacecraftMesh} id={id} />
        ))}
        {elliptic.map(({ id }) => (
          <Layer key={id} of={OrbitLine} id={id} />
        ))}
        {wayward.map(({ id }) => (
          <Layer key={id} of={ProbeLine} id={id} />
        ))}
        {comets.map((id) => (
          <Layer key={id} of={CometTail} id={id} />
        ))}
        <Layer of={CometJets} />
        <Layer of={MissionPath} />
        <Layer of={MissionAir} />
        <Layer of={MissionHalo} />
        <Layer of={MissionCraft} />
        <Layer of={MissionSmoke} />
        <Layer of={AsteroidCloud} />
        <Layer of={MotionTrails} />
        <OneByOne atOnce={elsewhere}>
          <Layer of={Apophis} />
          <Layer of={BirthdayWays} />
          <Layer of={CometCrash} />
          <Layer of={DartCrash} />
          <Layer of={CollisionScales} />
          <Layer of={VisitorMap} />
          <Layer of={EclipseShadow} />
          <Layer of={LandingMarks} />
          <Layer of={LagrangeMap} />
          <Layer of={Auroras} />
          <Layer of={MeteorStreams} />
          <Layer of={Meteors} />
          <Layer of={MoonPlumes} />
          <Layer of={Eruptions} />
          <Layer of={FieldLines} />
          <Layer of={DrapedFields} />
          <Layer of={RadiationBelts} />
          <Layer of={SolarSpiral} />
          <Layer of={WindBoundaries} />
          <Layer of={Winds} />
        </OneByOne>
      </Nearby>
      <Layer of={TripMachine} />
      <Layer of={TripLines} />
      <OneByOne atOnce={elsewhere}>
        <Layer of={Kilonova} />
        <Layer of={StarLife} />
        <Layer of={MoonStory} />
        <Layer of={TornStar} />
        <Layer of={TornMoon} />
        <Layer of={EarthPast} />
        <Layer of={StarSystem} />
        <Layer of={StarMap} />
        <Layer of={SizeLine} />
        <Layer of={CosmicWeb} />
        <Layer of={Galaxies} />
        <Layer of={GalaxyView} />
        <Layer of={GalacticCore} />
        <Layer of={GalacticHalo} />
        <Layer of={MiniSpiral} />
        <Layer of={NearGas} />
        <Layer of={VoyageWays} />
        <Layer of={Nebulae} />
        <Layer of={SagittariusA} />
        <Layer of={Merger} />
        <Layer of={Meeting} />
        <Layer of={Fall} />
        <Layer of={RadioWaves} />
        <Layer of={ReachFront} />
      </OneByOne>
      <LabelProjector />
      <AsciiRenderer onReady={onReady} onError={onError} />
    </Canvas>
  );
}
