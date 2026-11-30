import os
import shutil
import zipfile

def create_package():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    dist_dir = os.path.join(base_dir, 'dist')
    package_dir = os.path.join(base_dir, 'AlhelalStore')
    output_zip = os.path.join(base_dir, 'AlhelalStore.zip')

    if os.path.exists(package_dir):
        shutil.rmtree(package_dir)
    os.makedirs(package_dir, exist_ok=True)

    # 1. Copy the production standalone files into the ROOT of the package
    # So index.html is directly in the root as requested by rule #1, #5, #6
    shutil.copy(os.path.join(dist_dir, 'index.html'), os.path.join(package_dir, 'index.html'))
    shutil.copytree(os.path.join(dist_dir, 'assets'), os.path.join(package_dir, 'assets'))

    # 2. Copy run scripts and documentation into the root
    shutil.copy(os.path.join(base_dir, 'start.bat'), os.path.join(package_dir, 'start.bat'))
    shutil.copy(os.path.join(base_dir, 'start.sh'), os.path.join(package_dir, 'start.sh'))
    shutil.copy(os.path.join(base_dir, 'README.md'), os.path.join(package_dir, 'README.md'))
    shutil.copy(os.path.join(base_dir, 'package.json'), os.path.join(package_dir, 'package.json'))
    shutil.copy(os.path.join(base_dir, 'server.ts'), os.path.join(package_dir, 'server.ts'))
    shutil.copy(os.path.join(base_dir, 'tsconfig.json'), os.path.join(package_dir, 'tsconfig.json'))
    shutil.copy(os.path.join(base_dir, 'vite.config.ts'), os.path.join(package_dir, 'vite.config.ts'))
    shutil.copy(os.path.join(base_dir, '.env.example'), os.path.join(package_dir, '.env.example'))
    if os.path.exists(os.path.join(base_dir, 'firebase-applet-config.json')):
        shutil.copy(os.path.join(base_dir, 'firebase-applet-config.json'), os.path.join(package_dir, 'firebase-applet-config.json'))
    if os.path.exists(os.path.join(base_dir, 'firebase-blueprint.json')):
        shutil.copy(os.path.join(base_dir, 'firebase-blueprint.json'), os.path.join(package_dir, 'firebase-blueprint.json'))
    if os.path.exists(os.path.join(base_dir, 'firestore.rules')):
        shutil.copy(os.path.join(base_dir, 'firestore.rules'), os.path.join(package_dir, 'firestore.rules'))

    # 3. Copy full source code src/
    shutil.copytree(os.path.join(base_dir, 'src'), os.path.join(package_dir, 'src'))

    # 4. Create the ZIP archive
    print(f"Creating {output_zip}...")
    if os.path.exists(output_zip):
        os.remove(output_zip)

    with zipfile.ZipFile(output_zip, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk(package_dir):
            for file in files:
                full_path = os.path.join(root, file)
                rel_path = os.path.relpath(full_path, package_dir)
                zipf.write(full_path, arcname=rel_path)

    # Also copy to dist and public directories so it is served by express / vite
    public_dir = os.path.join(base_dir, 'public')
    os.makedirs(public_dir, exist_ok=True)
    shutil.copy(output_zip, os.path.join(dist_dir, 'AlhelalStore.zip'))
    shutil.copy(output_zip, os.path.join(public_dir, 'AlhelalStore.zip'))

    zip_size = os.path.getsize(output_zip) / (1024 * 1024)
    print(f"Successfully generated AlhelalStore.zip ({zip_size:.2f} MB)")

    # Print contents of root in ZIP
    with zipfile.ZipFile(output_zip, 'r') as zipf:
        print("\nZIP root entries:")
        for item in sorted(zipf.namelist())[:20]:
            print(" -", item)

if __name__ == '__main__':
    create_package()
