import runpy
from pathlib import Path

if __name__ == '__main__':
    namespace = runpy.run_path(str(Path(__file__).with_name('test_snapshot_boundary.py')))
    tests = [value for name, value in namespace.items() if name.startswith('test_') and callable(value)]
    for test in tests:
        test()
        print('PASS', test.__name__)
    print(f'PASS {len(tests)} snapshot boundary tests')
