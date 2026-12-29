import { useEffect, useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';

export type DuoLayoutMode =
  | 'outer-compact'
  | 'inner-landscape'
  | 'inner-book'
  | 'inner-portrait'
  | 'tabletop';

export interface DuoLayoutState {
  width: number;
  height: number;
  mode: DuoLayoutMode;
  /** True when the screen should display dual panes side by side */
  isDualPane: boolean;
  /** True when Apple HIG vertical side rail should be used to preserve vertical space */
  useSideRail: boolean;
  /** True when folded vertically in tabletop pose (upper display + lower controls) */
  isTabletop: boolean;
  /** True when the browser's native Device Posture API reports a partial fold */
  isFoldedPosture: boolean;
  /** True when Viewport Segments API reports 2 physical display segments */
  hasNativeSegments: boolean;
  /** Width of the vertical navigation rail (0 when bottom bar is active) */
  railWidth: number;
  /** Exact width for the left pane so the split boundary aligns cleanly with the center fold */
  leftPaneWidth: number;
  /** Safe padding buffer around the fold crease (higher in partially folded book mode) */
  hingeGutter: number;
  /** Upper segment height in tabletop mode */
  topSegmentHeight: number;
  /** Whether Apple Pencil / stylus input was detected */
  isStylusActive: boolean;
  /** Human-readable description for Settings diagnostics */
  deviceProfileLabel: string;
}

const RAIL_WIDTH = 64;

function readNativePosture(): 'continuous' | 'folded' {
  if (typeof navigator !== 'undefined' && navigator.devicePosture) {
    return navigator.devicePosture.type;
  }
  return 'continuous';
}

function readViewportSegments(): ReadonlyArray<DOMRect> {
  if (
    typeof window !== 'undefined' &&
    window.viewport &&
    Array.isArray(window.viewport.segments)
  ) {
    return window.viewport.segments;
  }
  return [];
}

/**
 * Hardware-aware layout hook calibrated specifically for Apple iPhone Duo (2026):
 * - Outer Display (closed): ~466 x 678 CSS px (5.4" passport ratio)
 * - Inner Display (open landscape): ~890 x 626 CSS px (7.6", center fold ~445px)
 * - Inner Display (open portrait): ~626 x 890 CSS px
 * - Supports Safari 27.1+ Device Posture API & Viewport Segments API with smooth responsive fallback.
 */
export function useDuoLayout(): DuoLayoutState {
  const { width, height } = useWindowDimensions();
  const [posture, setPosture] = useState<'continuous' | 'folded'>(readNativePosture);
  const [segments, setSegments] = useState<ReadonlyArray<DOMRect>>(readViewportSegments);
  const [isStylusActive, setIsStylusActive] = useState(false);

  useEffect(() => {
    const syncSegments = () => {
      setSegments(readViewportSegments());
      setPosture(readNativePosture());
    };

    window.addEventListener('resize', syncSegments);
    window.addEventListener('orientationchange', syncSegments);

    const devicePosture = navigator.devicePosture;
    if (devicePosture) {
      devicePosture.addEventListener('change', syncSegments);
    }

    const handlePointer = (ev: PointerEvent) => {
      if (ev.pointerType === 'pen') {
        setIsStylusActive(true);
      } else if (ev.pointerType === 'touch') {
        setIsStylusActive(false);
      }
    };
    window.addEventListener('pointerdown', handlePointer, { passive: true });

    return () => {
      window.removeEventListener('resize', syncSegments);
      window.removeEventListener('orientationchange', syncSegments);
      if (devicePosture) {
        devicePosture.removeEventListener('change', syncSegments);
      }
      window.removeEventListener('pointerdown', handlePointer);
    };
  }, []);

  return useMemo(() => {
    const isFoldedPosture = posture === 'folded';
    const hasTwoSegments = segments.length === 2;

    // Detect horizontal vs vertical segments if Safari Viewport Segments API is enabled
    const hasHorizontalSegments =
      hasTwoSegments && Math.abs(segments[0].left - segments[1].left) > 20;
    const hasVerticalSegments =
      hasTwoSegments && Math.abs(segments[0].top - segments[1].top) > 20;

    // Tabletop pose: vertically folded into top + bottom halves
    if (hasVerticalSegments || (isFoldedPosture && height > width && width >= 540)) {
      const topHeight = hasVerticalSegments
        ? Math.round(segments[0].height)
        : Math.round(height * 0.5);
      return {
        width,
        height,
        mode: 'tabletop',
        isDualPane: false,
        useSideRail: true,
        isTabletop: true,
        isFoldedPosture: true,
        hasNativeSegments: hasVerticalSegments,
        railWidth: RAIL_WIDTH,
        leftPaneWidth: Math.max(280, width - RAIL_WIDTH),
        hingeGutter: 12,
        topSegmentHeight: topHeight,
        isStylusActive,
        deviceProfileLabel: 'iPhone Duo · Tabletop Fold',
      };
    }

    // Dual-pane landscape / Book mode (Inner 7.6" unfolded ~890x626 or desktop/tablet)
    const isWideLandscape = width >= 720 && width >= height * 0.95;
    if (hasHorizontalSegments || isWideLandscape) {
      const railWidth = RAIL_WIDTH;
      // Align pane boundary with the physical fold line so no interactive element crosses the crease
      let foldX = Math.round(width / 2);
      let nativeHingeGap = 0;
      if (hasHorizontalSegments) {
        foldX = Math.round(segments[0].right);
        nativeHingeGap = Math.max(0, Math.round(segments[1].left - segments[0].right));
      }

      // Clamp left pane cleanly between 300px and 460px on large desktops,
      // while aligning precisely to the center crease on iPhone Duo (720px–1024px)
      const isDuoInnerRange = width <= 1040;
      const computedLeft = isDuoInnerRange
        ? Math.max(260, foldX - railWidth)
        : Math.min(430, Math.max(340, Math.round((width - railWidth) * 0.42)));

      const mode: DuoLayoutMode = isFoldedPosture ? 'inner-book' : 'inner-landscape';
      const hingeGutter = isFoldedPosture ? Math.max(12, nativeHingeGap) : Math.max(1, nativeHingeGap);

      return {
        width,
        height,
        mode,
        isDualPane: true,
        useSideRail: true,
        isTabletop: false,
        isFoldedPosture,
        hasNativeSegments: hasHorizontalSegments,
        railWidth,
        leftPaneWidth: computedLeft,
        hingeGutter,
        topSegmentHeight: 0,
        isStylusActive,
        deviceProfileLabel:
          mode === 'inner-book'
            ? 'iPhone Duo · Book Posture'
            : width <= 1040
              ? 'iPhone Duo · 7.6″ Inner Display'
              : 'Wide Split · Desktop / Tablet',
      };
    }

    // Inner display rotated to portrait (~626x890)
    if (width >= 560 && height > width) {
      return {
        width,
        height,
        mode: 'inner-portrait',
        isDualPane: false,
        useSideRail: true,
        isTabletop: false,
        isFoldedPosture,
        hasNativeSegments: false,
        railWidth: RAIL_WIDTH,
        leftPaneWidth: width - RAIL_WIDTH,
        hingeGutter: 0,
        topSegmentHeight: 0,
        isStylusActive,
        deviceProfileLabel: 'iPhone Duo · Inner Portrait',
      };
    }

    // Outer display (folded ~466x678) or standard phone
    const isOuterDuoLandscape = width >= 540 && width > height;
    return {
      width,
      height,
      mode: 'outer-compact',
      isDualPane: false,
      useSideRail: isOuterDuoLandscape,
      isTabletop: false,
      isFoldedPosture,
      hasNativeSegments: false,
      railWidth: isOuterDuoLandscape ? RAIL_WIDTH : 0,
      leftPaneWidth: width,
      hingeGutter: 0,
      topSegmentHeight: 0,
      isStylusActive,
      deviceProfileLabel:
        width >= 430 && width <= 500
          ? 'iPhone Duo · 5.4″ Outer Display'
          : 'Compact Mobile Display',
    };
  }, [width, height, posture, segments, isStylusActive]);
}
