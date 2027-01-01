import { useEffect, useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import type { NavPosition } from '../types/models';

export type DuoLayoutMode =
  | 'outer-compact'
  | 'inner-landscape'
  | 'inner-book'
  | 'inner-portrait'
  | 'tabletop';

export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface DuoLayoutState {
  width: number;
  height: number;
  mode: DuoLayoutMode;
  /** True when the screen should display dual panes side by side */
  isDualPane: boolean;
  /** True when vertical side rail is active (right or left) */
  useSideRail: boolean;
  /** Which edge hosts navigation: 'right' (native iPhone Duo), 'left', or 'bottom' */
  railEdge: 'right' | 'left' | 'bottom';
  /** True when folded vertically in tabletop pose (upper display + lower controls) */
  isTabletop: boolean;
  /** True when the browser's native Device Posture API reports a partial fold */
  isFoldedPosture: boolean;
  /** True when Viewport Segments API reports 2 physical display segments */
  hasNativeSegments: boolean;
  /** Width of the vertical navigation rail (0 when bottom bar is active) */
  railWidth: number;
  /** Extra top padding inside the vertical rail to clear iPhone Duo's top-corner camera/status cluster */
  railTopClearance: number;
  /** Live measured safe-area insets in CSS px */
  safeArea: SafeAreaInsets;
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

const DEFAULT_RAIL_WIDTH = 60;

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

function measureSafeAreaInsets(): SafeAreaInsets {
  if (typeof document === 'undefined' || !document.body) {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  const probe = document.createElement('div');
  probe.style.position = 'fixed';
  probe.style.visibility = 'hidden';
  probe.style.pointerEvents = 'none';
  probe.style.paddingTop = 'env(safe-area-inset-top, 0px)';
  probe.style.paddingRight = 'env(safe-area-inset-right, 0px)';
  probe.style.paddingBottom = 'env(safe-area-inset-bottom, 0px)';
  probe.style.paddingLeft = 'env(safe-area-inset-left, 0px)';
  document.body.appendChild(probe);
  const cs = window.getComputedStyle(probe);
  const insets: SafeAreaInsets = {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
  document.body.removeChild(probe);
  return insets;
}

/**
 * Hardware-aware layout hook calibrated specifically for Apple iPhone Duo (2026):
 * - Outer Display (closed, ~466 x 678 CSS px): Full-height content with vertical navigation
 *   placed inside the right-hand Duo control band (matching native iOS 27.1 apps and eliminating
 *   wasted empty side margins + bottom tab height loss).
 * - Inner Display (open landscape, ~890 x 626 CSS px): Fold-aligned dual-pane layout along the
 *   ~445px crease with consistent side-rail placement.
 * - Asymmetric Split View awareness: If iOS places system controls on the leading (left) edge,
 *   Auto mode automatically mirrors the vertical rail to the left side.
 */
export function useDuoLayout(navPreference: NavPosition = 'auto'): DuoLayoutState {
  const { width, height } = useWindowDimensions();
  const [posture, setPosture] = useState<'continuous' | 'folded'>(readNativePosture);
  const [segments, setSegments] = useState<ReadonlyArray<DOMRect>>(readViewportSegments);
  const [safeArea, setSafeArea] = useState<SafeAreaInsets>({
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  });
  const [isStylusActive, setIsStylusActive] = useState(false);

  useEffect(() => {
    const syncHardware = () => {
      setSegments(readViewportSegments());
      setPosture(readNativePosture());
      setSafeArea(measureSafeAreaInsets());
    };

    syncHardware();
    window.addEventListener('resize', syncHardware);
    window.addEventListener('orientationchange', syncHardware);

    const devicePosture = navigator.devicePosture;
    if (devicePosture) {
      devicePosture.addEventListener('change', syncHardware);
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
      window.removeEventListener('resize', syncHardware);
      window.removeEventListener('orientationchange', syncHardware);
      if (devicePosture) {
        devicePosture.removeEventListener('change', syncHardware);
      }
      window.removeEventListener('pointerdown', handlePointer);
    };
  }, []);

  return useMemo(() => {
    const isFoldedPosture = posture === 'folded';
    const hasTwoSegments = segments.length === 2;
    const hasHorizontalSegments =
      hasTwoSegments && Math.abs(segments[0].left - segments[1].left) > 20;
    const hasVerticalSegments =
      hasTwoSegments && Math.abs(segments[0].top - segments[1].top) > 20;

    // Resolve navigation rail edge (iPhone Duo native behavior defaults to right side rail,
    // or mirrors to left automatically if iOS Split View places system safe-area on the left)
    let railEdge: 'right' | 'left' | 'bottom';
    if (navPreference === 'right' || navPreference === 'left' || navPreference === 'bottom') {
      railEdge = navPreference;
    } else {
      // Auto mode: follow iPhone Duo native vertical control bar on BOTH outer and inner displays
      if (safeArea.left > 24 && safeArea.left > safeArea.right) {
        railEdge = 'left';
      } else {
        railEdge = 'right';
      }
    }

    const useSideRail = railEdge !== 'bottom';
    const activeEdgeInset =
      railEdge === 'right'
        ? safeArea.right
        : railEdge === 'left'
          ? safeArea.left
          : 0;

    // If iOS 27 reserves a right/left control band (>= 30px), fit our rail directly inside it
    // so zero extra pixels are wasted and the outer screen stays maximally wide!
    const railWidth = useSideRail
      ? Math.max(DEFAULT_RAIL_WIDTH, Math.round(activeEdgeInset))
      : 0;

    // When sitting inside iPhone Duo's system status band, clear the top-corner camera + clock/5G stack
    const railTopClearance =
      useSideRail && activeEdgeInset >= 30 ? 124 : Math.max(10, Math.round(safeArea.top));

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
        useSideRail,
        railEdge,
        isTabletop: true,
        isFoldedPosture: true,
        hasNativeSegments: hasVerticalSegments,
        railWidth,
        railTopClearance,
        safeArea,
        leftPaneWidth: Math.max(280, width - railWidth),
        hingeGutter: 12,
        topSegmentHeight: topHeight,
        isStylusActive,
        deviceProfileLabel: 'iPhone Duo · Tabletop Fold',
      };
    }

    // Dual-pane landscape / Book mode (Inner 7.6" unfolded ~890x626 or desktop/tablet)
    const isWideLandscape = width >= 720 && width >= height * 0.95;
    if (hasHorizontalSegments || isWideLandscape) {
      let foldX = Math.round(width / 2);
      let nativeHingeGap = 0;
      if (hasHorizontalSegments) {
        foldX = Math.round(segments[0].right);
        nativeHingeGap = Math.max(0, Math.round(segments[1].left - segments[0].right));
      }

      const isDuoInnerRange = width <= 1040;
      const contentWidth = width - railWidth;
      let computedLeft: number;

      if (isDuoInnerRange) {
        // Align exact pane seam onto the physical 445px fold axis regardless of rail side!
        if (railEdge === 'left') {
          computedLeft = Math.max(260, foldX - railWidth);
        } else if (railEdge === 'right') {
          computedLeft = Math.min(contentWidth - 300, Math.max(320, foldX));
        } else {
          computedLeft = Math.max(300, foldX);
        }
      } else {
        computedLeft = Math.min(440, Math.max(340, Math.round(contentWidth * 0.44)));
      }

      const mode: DuoLayoutMode = isFoldedPosture ? 'inner-book' : 'inner-landscape';
      const hingeGutter = isFoldedPosture
        ? Math.max(12, nativeHingeGap)
        : Math.max(1, nativeHingeGap);

      return {
        width,
        height,
        mode,
        isDualPane: true,
        useSideRail,
        railEdge,
        isTabletop: false,
        isFoldedPosture,
        hasNativeSegments: hasHorizontalSegments,
        railWidth,
        railTopClearance,
        safeArea,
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
        useSideRail,
        railEdge,
        isTabletop: false,
        isFoldedPosture,
        hasNativeSegments: false,
        railWidth,
        railTopClearance,
        safeArea,
        leftPaneWidth: width - railWidth,
        hingeGutter: 0,
        topSegmentHeight: 0,
        isStylusActive,
        deviceProfileLabel: 'iPhone Duo · Inner Portrait',
      };
    }

    // Outer display (5.4" folded ~466x678) — full height edge-to-edge with vertical side rail!
    return {
      width,
      height,
      mode: 'outer-compact',
      isDualPane: false,
      useSideRail,
      railEdge,
      isTabletop: false,
      isFoldedPosture,
      hasNativeSegments: false,
      railWidth,
      railTopClearance,
      safeArea,
      leftPaneWidth: width - railWidth,
      hingeGutter: 0,
      topSegmentHeight: 0,
      isStylusActive,
      deviceProfileLabel:
        width >= 380 && width <= 510
          ? 'iPhone Duo · 5.4″ Outer Display'
          : 'Compact Mobile Display',
    };
  }, [width, height, posture, segments, safeArea, isStylusActive, navPreference]);
}
