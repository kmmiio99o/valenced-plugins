#import "ZQLBackupDocumentPicker.h"

#import "Logger.h"
#import "ZQLBackupArchive.h"

#import <UIKit/UIKit.h>

typedef id _Nullable (^ZQLPickerHandler)(NSURL *url, NSString * _Nullable * _Nullable error);

@interface ZQLBackupDocumentPicker () <UIDocumentPickerDelegate>
@end

@implementation ZQLBackupDocumentPicker {
    NSLock *_lock;
    BOOL _open;
    BOOL _done;
    id _result;
    NSString *_error;
    dispatch_semaphore_t _signal;
    UIDocumentPickerViewController *_picker;
    ZQLPickerHandler _handler;
}

- (instancetype)init {
    if ((self = [super init])) _lock = [NSLock new];
    return self;
}

- (void)finish:(id)result error:(NSString *)error {
    [_lock lock];
    if (!_done) {
        _done = YES;
        _result = result;
        _error = [error copy];
        if (_signal) dispatch_semaphore_signal(_signal);
    }
    [_lock unlock];
}

- (id)runPicker:(UIDocumentPickerViewController * (^)(void))factory
        handler:(ZQLPickerHandler)handler {
    [_lock lock];
    if (_open) {
        [_lock unlock];
        ZQLRaise(@"Another file picker is already open");
    }
    _open = YES;
    _done = NO;
    _result = nil;
    _error = nil;
    _handler = [handler copy];
    _signal = dispatch_semaphore_create(0);
    [_lock unlock];

    dispatch_async(dispatch_get_main_queue(), ^{
        UIDocumentPickerViewController *picker = nil;
        UIViewController *presenter = nil;
        [self->_lock lock];
        BOOL done = self->_done;
        [self->_lock unlock];
        if (done) return;

        @try {
            presenter = self.scope.appActivity;
            if (!presenter) {
                [self finish:nil error:@"No view controller is available for the file picker"];
                return;
            }
            picker = factory();
            picker.delegate = self;
            [self->_lock lock];
            self->_picker = picker;
            [self->_lock unlock];
            [presenter presentViewController:picker animated:YES completion:nil];
        } @catch (NSException *exception) {
            [self finish:nil error:exception.reason ?: @"Unable to open the file picker"];
        }
    });

    dispatch_semaphore_wait(_signal, DISPATCH_TIME_FOREVER);

    [_lock lock];
    id result = _result;
    NSString *error = _error;
    _open = NO;
    _result = nil;
    _error = nil;
    _handler = nil;
    _signal = nil;
    [_lock unlock];

    if (error) ZQLRaise(@"%@", error);
    return result;
}

- (void)stop {
    [_lock lock];
    UIDocumentPickerViewController *picker = _picker;
    _picker = nil;
    [_lock unlock];

    [self finish:nil error:nil];
    if (picker) {
        dispatch_async(dispatch_get_main_queue(), ^{
            [picker dismissViewControllerAnimated:YES completion:nil];
        });
    }
}

- (BOOL)exportFileAtPath:(NSString *)path {
    NSURL *fileURL = [NSURL fileURLWithPath:path];
    id result = [self runPicker:^UIDocumentPickerViewController * {
        return [[UIDocumentPickerViewController alloc] initForExportingURLs:@[fileURL] asCopy:YES];
    } handler:^id(NSURL *url, NSString **error) {
        return path;
    }];
    return result != nil;
}

- (NSString *)openFileToPath:(NSString *)destination {
    id result = [self runPicker:^UIDocumentPickerViewController * {
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
        return [[UIDocumentPickerViewController alloc] initWithDocumentTypes:@[@"public.zip-archive"]
                                                                       inMode:UIDocumentPickerModeOpen];
#pragma clang diagnostic pop
    } handler:^id(NSURL *url, NSString **error) {
        BOOL secured = [url startAccessingSecurityScopedResource];
        [[NSFileManager defaultManager] removeItemAtPath:destination error:nil];
        NSError *copyError = nil;
        BOOL copied = url.path.length > 0 &&
            [[NSFileManager defaultManager] copyItemAtPath:url.path toPath:destination error:&copyError];
        if (secured) [url stopAccessingSecurityScopedResource];
        if (!copied) {
            ValencedLog(@"LocalBackup: cannot read the pick: %@", copyError.localizedDescription ?: @"unknown");
            *error = @"Unable to read the selected backup ZIP";
            return nil;
        }
        return destination;
    }];
    return result;
}

- (void)documentPicker:(UIDocumentPickerViewController *)controller
didPickDocumentsAtURLs:(NSArray<NSURL *> *)urls {
    [controller dismissViewControllerAnimated:YES completion:nil];
    NSURL *url = urls.firstObject;
    if (!url) {
        [self finish:nil error:nil];
        return;
    }

    ZQLPickerHandler handler;
    [_lock lock];
    handler = _handler;
    [_lock unlock];

    id result = nil;
    NSString *error = nil;
    @try {
        if (handler) result = handler(url, &error);
    } @catch (NSException *exception) {
        error = exception.reason;
    }
    [self finish:result error:error];
}

- (void)documentPickerWasCancelled:(UIDocumentPickerViewController *)controller {
    [controller dismissViewControllerAnimated:YES completion:nil];
    [self finish:nil error:nil];
}

@end
