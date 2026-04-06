import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AudioCaptureService } from '../../core/services/audio-capture.service';
import { CompassRendererService, RenderMode } from '../../core/services/compass-renderer.service';
import { PitchDetectionService } from '../../core/services/pitch-detection.service';
import { ScaleService } from '../../core/services/scale.service';
import { SessionHistoryService } from '../../core/services/session-history.service';
import { ModeNavComponent } from '../../shared/components/mode-nav/mode-nav.component';
import { ScaleSelectorComponent } from '../../shared/components/scale-selector/scale-selector.component';
import { VocalPortraitComponent } from '../../shared/components/vocal-portrait/vocal-portrait.component';

@Component({
  selector: 'app-canvas',
  templateUrl: './canvas.component.html',
  styleUrl: './canvas.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModeNavComponent, ScaleSelectorComponent, VocalPortraitComponent],
})
export class CanvasComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvasEl') private readonly canvasRef!: ElementRef<HTMLCanvasElement>;

  private readonly zone = inject(NgZone);
  private readonly route = inject(ActivatedRoute);
  private readonly audioCapture = inject(AudioCaptureService);
  private readonly pitchDetection = inject(PitchDetectionService);
  private readonly compassRenderer = inject(CompassRendererService);
  private readonly sessionHistory = inject(SessionHistoryService);
  private readonly scaleService = inject(ScaleService);

  protected readonly showPortrait = signal(false);

  private resizeObserver!: ResizeObserver;
  private audioLoopId: number | null = null;

  ngAfterViewInit(): void {
    const canvas = this.canvasRef.nativeElement;
    const mode = (this.route.snapshot.data['mode'] as RenderMode) ?? 'wave';

    this.compassRenderer.init(canvas);
    this.compassRenderer.setMode(mode);

    this.resizeObserver = new ResizeObserver(() => this.compassRenderer.resize());
    this.resizeObserver.observe(canvas);

    if (this.audioCapture.state() === 'active') {
      this.startAudioLoop();
    } else {
      this.audioCapture.requestMicrophone().then(() => {
        if (this.audioCapture.state() === 'active') this.startAudioLoop();
      });
    }
  }

  protected onClosePortrait(): void {
    this.showPortrait.set(false);
  }

  private startAudioLoop(): void {
    if (this.audioLoopId !== null) return;
    this.zone.runOutsideAngular(() => {
      const loop = () => {
        this.audioLoopId = requestAnimationFrame(loop);

        const analyser = this.audioCapture.analyser;
        if (!analyser) return;

        const pitch = this.pitchDetection.detect(analyser);

        this.sessionHistory.onPitch(pitch);

        this.compassRenderer.update(
          pitch,
          this.pitchDetection.lastRms,
          this.pitchDetection.waveformBuffer,
          this.scaleService.activeNotes(),
        );
      };
      this.audioLoopId = requestAnimationFrame(loop);
    });
  }

  ngOnDestroy(): void {
    if (this.audioLoopId !== null) {
      cancelAnimationFrame(this.audioLoopId);
      this.audioLoopId = null;
    }
    this.resizeObserver?.disconnect();
    this.compassRenderer.destroy();
  }
}
