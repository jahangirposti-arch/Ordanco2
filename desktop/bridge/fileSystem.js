import { windows } from './windows.js';

/** expo-file-system, on Windows: what reading the tags of a song and keeping its cover need. */
const { files } = windows;
export const FileMode = Object.freeze({ ReadOnly: 'r' });

const joined = parts => parts.map(part => (typeof part === 'string' ? part : part.uri)).reduce((path, part) => path.replace(/\/+$/, '') + '/' + part);

export class Directory {
  constructor(...parts) { this.uri = joined(parts); }

  create() { return files.makeDirectory(this.uri); }
}

export class File {
  constructor(...parts) { this.uri = joined(parts); }

  open() {
    const { uri } = this;
    return {
      offset: 0,
      async readBytes(length) {
        const bytes = await files.readBytes(uri, this.offset, length);
        this.offset += bytes.length;
        return bytes;
      },
      close() {},
    };
  }

  write(content) { return typeof content === 'string' ? files.write(this.uri, content, 'utf8') : files.writeBytes(this.uri, content); }
}
