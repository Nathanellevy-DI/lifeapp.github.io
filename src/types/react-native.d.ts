declare module 'react-native' {
  import type * as React from 'react';

  export interface WebStyleExtensions {
    cursor?: string;
    outlineStyle?: string;
    outlineWidth?: number;
    outlineColor?: string;
    userSelect?: 'none' | 'text' | 'all' | 'auto';
    transitionProperty?: string;
    transitionDuration?: string;
    transitionTimingFunction?: string;
    boxSizing?: 'border-box' | 'content-box';
    whiteSpace?: 'normal' | 'nowrap' | 'pre' | 'pre-wrap';
    wordBreak?: 'normal' | 'break-word' | 'break-all';
    fontVariantNumeric?: string;
    WebkitTapHighlightColor?: string;
    touchAction?: string;
    overflowX?: 'visible' | 'hidden' | 'scroll' | 'auto';
    overflowY?: 'visible' | 'hidden' | 'scroll' | 'auto';
    position?: 'relative' | 'absolute' | 'fixed' | 'sticky';
    gap?: number;
    rowGap?: number;
    columnGap?: number;
    paddingTop?: number | string;
    paddingBottom?: number | string;
    paddingLeft?: number | string;
    paddingRight?: number | string;
    paddingHorizontal?: number | string;
    paddingVertical?: number | string;
    marginTop?: number | string;
    marginBottom?: number | string;
    marginLeft?: number | string;
    marginRight?: number | string;
    marginHorizontal?: number | string;
    marginVertical?: number | string;
    width?: number | string;
    height?: number | string;
    minWidth?: number | string;
    minHeight?: number | string;
    maxWidth?: number | string;
    maxHeight?: number | string;
    top?: number | string;
    bottom?: number | string;
    left?: number | string;
    right?: number | string;
  }

  export interface ViewStyle extends WebStyleExtensions {
    flex?: number;
    flexGrow?: number;
    flexShrink?: number;
    flexBasis?: number | string;
    flexDirection?: 'row' | 'column' | 'row-reverse' | 'column-reverse';
    flexWrap?: 'wrap' | 'nowrap' | 'wrap-reverse';
    justifyContent?:
      | 'flex-start'
      | 'flex-end'
      | 'center'
      | 'space-between'
      | 'space-around'
      | 'space-evenly';
    alignItems?: 'flex-start' | 'flex-end' | 'center' | 'stretch' | 'baseline';
    alignSelf?: 'auto' | 'flex-start' | 'flex-end' | 'center' | 'stretch' | 'baseline';
    backgroundColor?: string;
    borderColor?: string;
    borderTopColor?: string;
    borderBottomColor?: string;
    borderLeftColor?: string;
    borderRightColor?: string;
    borderWidth?: number;
    borderTopWidth?: number;
    borderBottomWidth?: number;
    borderLeftWidth?: number;
    borderRightWidth?: number;
    borderStyle?: 'solid' | 'dotted' | 'dashed';
    borderRadius?: number;
    borderTopLeftRadius?: number;
    borderTopRightRadius?: number;
    borderBottomLeftRadius?: number;
    borderBottomRightRadius?: number;
    padding?: number | string;
    margin?: number | string;
    opacity?: number;
    overflow?: 'visible' | 'hidden' | 'scroll';
    zIndex?: number;
    transform?: Array<Record<string, number | string>>;
    shadowColor?: string;
    shadowOffset?: { width: number; height: number };
    shadowOpacity?: number;
    shadowRadius?: number;
    elevation?: number;
    pointerEvents?: 'box-none' | 'none' | 'box-only' | 'auto';
  }

  export interface TextStyle extends ViewStyle {
    color?: string;
    fontFamily?: string;
    fontSize?: number;
    fontStyle?: 'normal' | 'italic';
    fontWeight?:
      | 'normal'
      | 'bold'
      | '100'
      | '200'
      | '300'
      | '400'
      | '500'
      | '600'
      | '700'
      | '800'
      | '900';
    letterSpacing?: number;
    lineHeight?: number;
    textAlign?: 'auto' | 'left' | 'right' | 'center' | 'justify';
    textDecorationLine?: 'none' | 'underline' | 'line-through' | 'underline line-through';
    textTransform?: 'none' | 'capitalize' | 'uppercase' | 'lowercase';
  }

  export type StyleProp<T> =
    | T
    | false
    | null
    | undefined
    | ReadonlyArray<StyleProp<T>>;

  export interface ViewProps {
    style?: StyleProp<ViewStyle>;
    children?: React.ReactNode;
    nativeID?: string;
    testID?: string;
    role?: string;
    accessibilityLabel?: string;
    accessibilityRole?: string;
    pointerEvents?: 'box-none' | 'none' | 'box-only' | 'auto';
    onLayout?: (event: {
      nativeEvent: { layout: { x: number; y: number; width: number; height: number } };
    }) => void;
    [key: string]: unknown;
  }

  export interface TextProps {
    style?: StyleProp<TextStyle>;
    children?: React.ReactNode;
    numberOfLines?: number;
    selectable?: boolean;
    nativeID?: string;
    role?: string;
    accessibilityRole?: string;
    dir?: 'auto' | 'ltr' | 'rtl';
    [key: string]: unknown;
  }

  export interface PressableStateCallbackType {
    pressed: boolean;
    hovered?: boolean;
    focused?: boolean;
  }

  export interface PressableProps {
    style?: StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);
    children?:
      | React.ReactNode
      | ((state: PressableStateCallbackType) => React.ReactNode);
    onPress?: (event?: unknown) => void;
    onLongPress?: (event?: unknown) => void;
    disabled?: boolean;
    accessibilityLabel?: string;
    accessibilityRole?: string;
    accessibilityState?: Record<string, unknown>;
    nativeID?: string;
    testID?: string;
    hitSlop?: number | { top?: number; bottom?: number; left?: number; right?: number };
    [key: string]: unknown;
  }

  export interface ScrollViewProps extends ViewProps {
    horizontal?: boolean;
    showsHorizontalScrollIndicator?: boolean;
    showsVerticalScrollIndicator?: boolean;
    contentContainerStyle?: StyleProp<ViewStyle>;
    keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  }

  export interface TextInputProps {
    style?: StyleProp<TextStyle>;
    value?: string;
    defaultValue?: string;
    placeholder?: string;
    placeholderTextColor?: string;
    onChangeText?: (text: string) => void;
    onSubmitEditing?: () => void;
    onFocus?: () => void;
    onBlur?: () => void;
    multiline?: boolean;
    numberOfLines?: number;
    autoFocus?: boolean;
    autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
    autoCorrect?: boolean;
    keyboardType?: 'default' | 'numeric' | 'email-address' | 'phone-pad' | 'decimal-pad';
    returnKeyType?: 'done' | 'go' | 'next' | 'search' | 'send';
    editable?: boolean;
    maxLength?: number;
    nativeID?: string;
    accessibilityLabel?: string;
    dir?: 'auto' | 'ltr' | 'rtl';
    [key: string]: unknown;
  }

  export interface ModalProps {
    visible?: boolean;
    transparent?: boolean;
    animationType?: 'none' | 'slide' | 'fade';
    onRequestClose?: () => void;
    children?: React.ReactNode;
  }

  export const View: React.ComponentType<ViewProps>;
  export const Text: React.ComponentType<TextProps>;
  export const Pressable: React.ComponentType<PressableProps>;
  export const ScrollView: React.ComponentType<ScrollViewProps>;
  export const TextInput: React.ForwardRefExoticComponent<
    TextInputProps & React.RefAttributes<{ focus: () => void; blur: () => void }>
  >;
  export const Modal: React.ComponentType<ModalProps>;

  export const StyleSheet: {
    create<T extends Record<string, ViewStyle | TextStyle>>(styles: T): T;
    flatten<T>(style: StyleProp<T>): T;
    hairlineWidth: number;
  };

  export const Platform: {
    OS: 'web' | 'ios' | 'android';
    select<T>(specifics: { web?: T; ios?: T; android?: T; default?: T }): T;
  };

  export const Linking: {
    openURL(url: string): Promise<void>;
    canOpenURL(url: string): Promise<boolean>;
  };

  export function useWindowDimensions(): {
    width: number;
    height: number;
    scale: number;
    fontScale: number;
  };
}

// Safari 27.1+ / W3C Foldable Device Posture & Viewport Segments APIs
interface DevicePosture extends EventTarget {
  readonly type: 'continuous' | 'folded';
  onchange: ((this: DevicePosture, ev: Event) => unknown) | null;
}

interface ViewportSegmentsAPI {
  readonly segments: ReadonlyArray<DOMRect> | null;
}

interface Navigator {
  readonly devicePosture?: DevicePosture;
}

interface Window {
  readonly viewport?: ViewportSegmentsAPI;
}
