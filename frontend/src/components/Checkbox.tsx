// The app's checkbox: the platform's own input, so keys, labels and screen
// readers work as ever, drawn by us so it looks the same everywhere.
import type { JSX } from 'solid-js';
import './checkbox.css';

export default function Checkbox(props: JSX.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} type="checkbox" class={`checkbox ${props.class ?? ''}`} />;
}
