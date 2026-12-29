#import "MYEAvatarShapes.h"

#import "Logger.h"

#import <QuartzCore/QuartzCore.h>
#import <math.h>
#import <objc/runtime.h>

NS_ASSUME_NONNULL_BEGIN

#pragma mark - Constants mirrored from AvatarShapes.kt

static const NSInteger kMYELobes = 9;
static const CGFloat kMYEDepth = 0.20f;
static const CGFloat kMYEAvatarScale = 1.12f;
static const NSInteger kMYESteps = 180;

#pragma mark - Layout guards (never mask large media)

static const CGFloat kMYEMinAspectRatio = 0.6;
static const CGFloat kMYEMaxAspectRatio = 1.7;
static const CGFloat kMYEMaxAvatarWidth = 300.0;

#pragma mark - Associated-object keys

static char kMYEOriginalIMPKey;
static char kMYEOriginalMaskKey;
static char kMYEOwnedMaskKey;

static BOOL sLoggedNoAvatarClasses = NO;

@interface MYEAvatarShapes ()
- (void)installHooks;
- (void)applyCurrentState;
- (void)applyMaskToView:(UIView *)view;
- (void)clearMaskIfOwned:(UIView *)view;
@end

#pragma mark - Helpers

static void MYEDispatchMain(dispatch_block_t block) {
    if ([NSThread isMainThread]) block();
    else dispatch_async(dispatch_get_main_queue(), block);
}

static NSMutableSet<NSString *> *MYESwizzledClasses(void) {
    static NSMutableSet<NSString *> *set;
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        set = [NSMutableSet set];
    });
    return set;
}

/** Nearest swizzled class in the hierarchy's stored original -layoutSubviews IMP. */
static IMP _Nullable MYELookupOriginal(Class cls) {
    for (Class c = cls; c != Nil; c = class_getSuperclass(c)) {
        NSValue *value = objc_getAssociatedObject((id)c, &kMYEOriginalIMPKey);
        if (value) return (IMP)value.pointerValue;
    }
    return NULL;
}

static BOOL MYEIsUIViewSubclass(Class cls) {
    for (Class c = cls; c != Nil; c = class_getSuperclass(c)) {
        if (c == [UIView class]) return YES;
    }
    return NO;
}

static BOOL MYEPassesGuards(UIView *view) {
    CGRect bounds = view.bounds;
    if (CGRectIsEmpty(bounds)) return NO;
    if (bounds.size.width > kMYEMaxAvatarWidth) return NO;
    CGFloat ratio = bounds.size.width / bounds.size.height;
    if (ratio < kMYEMinAspectRatio || ratio > kMYEMaxAspectRatio) return NO;
    return YES;
}

#pragma mark - Path math (AvatarShapes.createPath)

/**
 * Unit-space flower path, affine-scaled onto the view bounds.
 *
 * Kotlin (view-local, origin-less, y-down — same as iOS):
 *   angle  = i / STEPS * 2π
 *   radius = 0.5 * (1 - DEPTH + DEPTH * (0.5 + 0.5 * cos(LOBES * angle)))
 *   x = width  * (0.5 + radius * cos(angle - π/2))
 *   y = height * (0.5 + radius * sin(angle - π/2))
 *
 * The unit path is then scaled by AVATAR_SCALE around the view center —
 * the iOS equivalent of Android's scale{X,Y} = 1.12 with the lobed outline
 * clipped in unscaled view space.
 */
static CGPathRef MYECreateMaskPath(CGRect bounds) {
    CGMutablePathRef unit = CGPathCreateMutable();
    for (NSInteger i = 0; i <= kMYESteps; i++) {
        CGFloat angle = (CGFloat)i / (CGFloat)kMYESteps * (CGFloat)(2.0 * M_PI);
        CGFloat radius = (CGFloat)(0.5 * (1.0 - (double)kMYEDepth
                                          + (double)kMYEDepth * (0.5 + 0.5 * cos((double)kMYELobes * (double)angle))));
        CGFloat x = (CGFloat)(0.5 + (double)radius * cos((double)angle - M_PI_2));
        CGFloat y = (CGFloat)(0.5 + (double)radius * sin((double)angle - M_PI_2));
        if (i == 0) CGPathMoveToPoint(unit, NULL, x, y);
        else CGPathAddLineToPoint(unit, NULL, x, y);
    }
    CGPathCloseSubpath(unit);

    // p' = (p - 0.5) * size * SCALE + 0.5 * size, i.e. scale first, then
    // translate — CGAffineTransformConcat applies t1 before t2.
    CGFloat w = bounds.size.width;
    CGFloat h = bounds.size.height;
    CGAffineTransform t = CGAffineTransformConcat(
        CGAffineTransformMakeScale(w * kMYEAvatarScale, h * kMYEAvatarScale),
        CGAffineTransformMakeTranslation(0.5 * w * (1.0 - kMYEAvatarScale),
                                         0.5 * h * (1.0 - kMYEAvatarScale)));
    CGPathRef scaled = CGPathCreateCopyByTransformingPath(unit, &t);
    CGPathRelease(unit);
    return scaled;
}

#pragma mark - Swizzled -layoutSubviews

static void MYELayoutSubviewsHook(id self, SEL _cmd) {
    IMP original = MYELookupOriginal(object_getClass(self));
    if (original && original != (IMP)MYELayoutSubviewsHook) {
        ((void (*)(id, SEL))original)(self, _cmd);
    }

    if (![self isKindOfClass:[UIView class]]) return;
    UIView *view = (UIView *)self;
    MYEAvatarShapes *shapes = [MYEAvatarShapes shared];
    if ([shapes isEnabled] && MYEPassesGuards(view)) {
        [shapes applyMaskToView:view];
    } else {
        [shapes clearMaskIfOwned:view];
    }
}

static BOOL MYESwizzleLayoutSubviews(Class cls) {
    SEL originalSelector = @selector(layoutSubviews);
    Method originalMethod = class_getInstanceMethod(cls, originalSelector);
    if (!originalMethod) return NO;

    IMP original = MYELookupOriginal(cls);
    if (!original) original = method_getImplementation(originalMethod);
    if (!original || original == (IMP)MYELayoutSubviewsHook) return NO;

    const char *encoding = method_getTypeEncoding(originalMethod);

    // Prefixed carrier selector. The class gets its own Method struct for it,
    // so exchange never mutates a struct shared with superclasses.
    SEL carrierSelector = NSSelectorFromString(@"mye_layoutSubviews");
    if (!class_addMethod(cls, carrierSelector, (IMP)MYELayoutSubviewsHook, encoding)) {
        Method carrier = class_getInstanceMethod(cls, carrierSelector);
        if (!carrier || method_getImplementation(carrier) != (IMP)MYELayoutSubviewsHook) return NO;
    }
    Method carrierMethod = class_getInstanceMethod(cls, carrierSelector);

    if (class_addMethod(cls, originalSelector, method_getImplementation(carrierMethod), encoding)) {
        // The class inherited -layoutSubviews: override it with the hook and
        // keep the carrier as a back-door to the original implementation.
        class_replaceMethod(cls, carrierSelector, original, encoding);
    } else {
        // The class implements -layoutSubviews itself: exchange within the
        // class only — both Method structs belong to cls.
        method_exchangeImplementations(class_getInstanceMethod(cls, originalSelector), carrierMethod);
    }

    objc_setAssociatedObject((id)cls, &kMYEOriginalIMPKey,
                             [NSValue valueWithPointer:(const void *)original],
                             OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    return YES;
}

#pragma mark - MYEAvatarShapes

@implementation MYEAvatarShapes {
    NSHashTable<UIView *> *_masked;
}

+ (instancetype)shared {
    static MYEAvatarShapes *shared;
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        shared = [[MYEAvatarShapes alloc] init];
    });
    return shared;
}

- (instancetype)init {
    if ((self = [super init])) {
        _masked = [NSHashTable weakObjectsHashTable];
        _enabled = YES; // AvatarShapes(initiallyEnabled = true)
    }
    return self;
}

- (void)startApplying {
    MYEDispatchMain(^{
        self->_enabled = YES;
        [self applyCurrentState];
    });
}

- (void)setEnabled:(BOOL)enabled {
    MYEDispatchMain(^{
        self->_enabled = enabled;
        [self applyCurrentState];
    });
}

- (void)stopAndClear {
    MYEDispatchMain(^{
        self->_enabled = NO;
        for (UIView *view in [self->_masked allObjects]) {
            [self clearMaskIfOwned:view];
        }
        [self->_masked removeAllObjects];
    });
}

- (void)applyCurrentState {
    NSArray<UIView *> *views = [_masked allObjects];
    if (_enabled) {
        [self installHooks];
        for (UIView *view in views) {
            if (MYEPassesGuards(view)) [self applyMaskToView:view];
            else [self clearMaskIfOwned:view];
            [view setNeedsLayout];
        }
    } else {
        // Views stay in _masked so a later enable can re-apply immediately.
        for (UIView *view in views) [self clearMaskIfOwned:view];
    }
}

- (void)installHooks {
    int count = objc_getClassList(NULL, 0);
    if (count <= 0) return;
    __unsafe_unretained Class *list = (__unsafe_unretained Class *)malloc((size_t)count * sizeof(Class));
    if (!list) return;
    count = objc_getClassList(list, count);

    NSInteger candidates = 0;
    NSInteger hooked = 0;
    NSMutableSet<NSString *> *swizzled = MYESwizzledClasses();
    for (int i = 0; i < count; i++) {
        Class cls = list[i];
        NSString *name = NSStringFromClass(cls);
        if ([name rangeOfString:@"avatar" options:NSCaseInsensitiveSearch].location == NSNotFound) continue;
        if ([name hasPrefix:@"MYE"]) continue; // our own classes
        if (!MYEIsUIViewSubclass(cls)) continue;
        candidates++;
        if ([swizzled containsObject:name]) continue;
        if (!MYESwizzleLayoutSubviews(cls)) continue;
        [swizzled addObject:name];
        hooked++;
    }
    free(list);

    if (hooked > 0) ValencedLog(@"Expressive: hooked %ld avatar view class(es)", (long)hooked);
    if (candidates == 0 && !sLoggedNoAvatarClasses) {
        sLoggedNoAvatarClasses = YES;
        ValencedLog(@"Expressive: no avatar view classes found");
    }
}

- (void)applyMaskToView:(UIView *)view {
    CGRect bounds = view.bounds;
    if (CGRectIsEmpty(bounds)) return;

    CAShapeLayer *owned = objc_getAssociatedObject(view, &kMYEOwnedMaskKey);
    if (!owned || view.layer.mask != owned) {
        // First claim (or the app replaced our mask): remember the previous
        // mask so disable/stop can restore it — iOS twin of AvatarState.
        id previous = view.layer.mask ?: (id)[NSNull null];
        owned = [CAShapeLayer layer];
        owned.fillColor = [UIColor blackColor].CGColor;
        objc_setAssociatedObject(view, &kMYEOriginalMaskKey, previous, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        objc_setAssociatedObject(view, &kMYEOwnedMaskKey, owned, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        view.layer.mask = owned;
    }
    if (!owned.path || !CGRectEqualToRect(owned.frame, bounds)) {
        owned.frame = bounds;
        CGPathRef path = MYECreateMaskPath(bounds);
        owned.path = path; // the layer retains the path
        CGPathRelease(path);
    }
    [_masked addObject:view];
}

- (void)clearMaskIfOwned:(UIView *)view {
    CAShapeLayer *owned = objc_getAssociatedObject(view, &kMYEOwnedMaskKey);
    if (!owned) return;
    id previous = objc_getAssociatedObject(view, &kMYEOriginalMaskKey);
    if (view.layer.mask == owned) {
        CALayer *restore = (previous && previous != (id)[NSNull null]) ? (CALayer *)previous : nil;
        view.layer.mask = restore;
    }
    objc_setAssociatedObject(view, &kMYEOwnedMaskKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    objc_setAssociatedObject(view, &kMYEOriginalMaskKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
}

@end

NS_ASSUME_NONNULL_END
