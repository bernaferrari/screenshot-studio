/** A recording belongs to one MCP session. It never writes or executes generated code. */
export type RecordedTap = {back: true} | {x: number; y: number} | {label: string};

function statement(tap: RecordedTap): string {
  if ('back' in tap) return 'await d.back();';
  if ('label' in tap) {
    const literal = tap.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return `await d.tap(${JSON.stringify(literal)});`;
  }
  return `await d.tapAt(${tap.x}, ${tap.y});`;
}

export class TourRecording {
  private steps: RecordedTap[] = [];
  private scenes = new Map<string, RecordedTap[]>();
  private device?: string;

  constructor(private app: string) {}

  select(device: string) {
    if (this.device && this.device !== device) throw new Error('Finish or cancel this recording before switching devices.');
    this.device = device;
  }

  tap(action: RecordedTap) { this.steps.push(action); }

  shot(name: string) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(name) || this.scenes.has(name))
      throw new Error('Choose a unique scene name like 01-home, using letters, digits, underscores and hyphens.');
    this.scenes.set(name, this.steps);
    this.steps = [];
  }

  finish() {
    if (!this.scenes.size || this.steps.length) throw new Error('Mark the current screen with shot before finishing.');
    const scenes = [...this.scenes].map(([name, steps]) => {
      const reach = steps.length ? `async d => { ${steps.map(statement).join(' ')} }` : 'null';
      return `      [${JSON.stringify(name)}]: ${reach},`;
    });
    return [
      "import type {Tour} from 'screenshot-studio';", '',
      'export default {', `  app: ${JSON.stringify(this.app)},`, '  scenes: {', '    light: {',
      ...scenes, '    },', '  },', '} satisfies Tour;', '',
    ].join('\n');
  }
}
