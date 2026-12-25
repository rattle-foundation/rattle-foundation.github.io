/** For the keyboard: unseen until it has the focus, like a skip link. A click or tap on the stage does the same. */
export function PauseKey({ stopped, toggle }: { stopped: boolean; toggle: () => void }) {
  return (
    <button
      type="button"
      className="pause-key"
      onClick={(e) => {
        e.stopPropagation();
        toggle();
      }}
    >
      {stopped ? 'Play the animation' : 'Pause the animation'}
    </button>
  );
}
