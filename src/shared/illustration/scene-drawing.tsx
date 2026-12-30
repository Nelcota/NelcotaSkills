import { SCENES, type SceneName } from './scenes'

type SceneDrawingProps = {
  name: SceneName
  isBroken: boolean
}

/** The drawing of a scene, with its mistake or without it. Only for the eyes. */
export const SceneDrawing = ({ name, isBroken }: SceneDrawingProps) => {
  return (
    <span
      aria-hidden="true"
      data-broken={isBroken}
      className="scene"
    >
      {SCENES[name].drawing}
    </span>
  )
}
