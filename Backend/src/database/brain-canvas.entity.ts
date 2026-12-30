import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('brain_canvases')
export class BrainCanvasEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ length: 200 }) name!: string;
  @Column({ name: 'created_by', type: 'uuid', nullable: true }) createdBy!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('brain_canvas_parts')
@Index(['canvasId', 'name'], { unique: true })
export class BrainCanvasPartEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'canvas_id', type: 'uuid' }) canvasId!: string;
  @Column({ length: 120 }) name!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('brain_canvas_files')
export class BrainCanvasFileEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'canvas_id', type: 'uuid' }) canvasId!: string;
  @Index()
  @Column({ name: 'part_id', type: 'uuid' }) partId!: string;
  @Column({ name: 'file_name', length: 255 }) fileName!: string;
  @Column({ name: 'mime_type', length: 120 }) mimeType!: string;
  @Column({ name: 'byte_size', type: 'int' }) byteSize!: number;
  @Column({ type: 'bytea', nullable: true }) content!: Buffer | null;
  @Column({ name: 'storage_path', type: 'text', nullable: true }) storagePath!: string | null;
  @Column({ name: 'extracted_text', type: 'text', nullable: true }) extractedText!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('brain_canvas_brands')
@Index(['canvasId', 'brandId'], { unique: true })
export class BrainCanvasBrandEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Index()
  @Column({ name: 'canvas_id', type: 'uuid' }) canvasId!: string;
  @Index()
  @Column({ name: 'brand_id', type: 'uuid' }) brandId!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity('brain_canvas_syncs')
@Index(['fileId', 'brandId'], { unique: true })
export class BrainCanvasSyncEntity {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'file_id', type: 'uuid' }) fileId!: string;
  @Column({ name: 'brand_id', type: 'uuid' }) brandId!: string;
  @Column({ name: 'knowledge_file_id', type: 'uuid', nullable: true }) knowledgeFileId!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}
