<script lang="ts">
  interface Props {
    label: string;
    /** A line under the label saying what the switch does. */
    description?: string;
    checked: boolean;
    onchange: (checked: boolean) => void;
  }

  let { label, description, checked, onchange }: Props = $props();
</script>

<label>
  <span class="text">
    <span>{label}</span>
    {#if description}<span class="description">{description}</span>{/if}
  </span>
  <input
    type="checkbox"
    role="switch"
    {checked}
    onchange={(event) => {
      onchange(event.currentTarget.checked);
    }}
  />
</label>

<style>
  label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    font-size: var(--text-md);
  }

  .text {
    display: grid;
    gap: 2px;
  }

  .description {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  input {
    appearance: none;
    position: relative;
    flex: none;
    width: 32px;
    height: 18px;
    margin: 0;
    border-radius: 9px;
    background: var(--color-line);
    transition: background-color var(--duration-quick) var(--ease-out);
  }

  input::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--color-surface);
    box-shadow: 0 1px 2px var(--color-shadow);
    transition: transform var(--duration-quick) var(--ease-out);
  }

  input:checked {
    background: var(--color-accent);
  }

  input:checked::after {
    transform: translateX(14px);
  }
</style>
