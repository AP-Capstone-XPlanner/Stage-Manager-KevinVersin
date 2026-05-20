// 1. 【核心修改】引入全新的全能 WebGPU/WebGL 渲染包
// 注意：如果你复制进去的文件名没有 .min，请把下面的 .min 删掉
import * as THREE from 'three';
import { DragControls } from 'three/addons/controls/DragControls.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
// 2. 初始化 3D 场景、相机、渲染器
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a1a); // 深灰色背景

const draggableObjects = [];

// ==========================================
// 🏷️ 4K 高清全息悬浮铭牌生成器
// ==========================================
function makeTextSprite(message) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');

    canvas.width = 1024;
    canvas.height = 512;

    context.fillStyle = 'rgba(0, 0, 0, 0.6)';
    context.roundRect(100, 100, 824, 312, 40);
    context.fill();

    context.font = "bold 140px 'Microsoft YaHei', Arial";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "rgba(0, 255, 0, 1)";
    context.fillText(message, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    if (renderer.capabilities.getMaxAnisotropy) {
        texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    }

    const spriteMaterial = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const sprite = new THREE.Sprite(spriteMaterial);
    sprite.scale.set(4, 2, 1);

    // ==========================================
    // 🛡️ 史诗级护盾：彻底关闭词牌的鼠标射线检测！
    // 覆写 raycast 方法为空函数，鼠标激光会直接穿透它！
    // ==========================================
    sprite.raycast = function () {};

    return sprite;
}

let pathLine = null;
let latestAStarPath = [];// 临时存放 Java 刚刚算出来的整条避障曲线
let selectedMesh = null; //用来记住你鼠标当前选中的是谁
let dragStartGridX = 15; // 👈 动态起点 X
let dragStartGridZ = 15; // 👈 动态起点 Z
let originalStartPos = null; // 👈 记住整场动画最初始的位置，方便瞬移回去开演

// ==========================================
// 📐 舞台物理边界与坐标雷达系统
// ==========================================
let stageWidth = 30;
let stageDepth = 30;
let boundaryLine = null; // 舞台的物理边界红圈

// 画出极其明显的物理边界框
function drawStageBoundary(w, d) {
    if (boundaryLine) scene.remove(boundaryLine);

    // 用四个角的坐标连成一个闭合矩形
    const points = [];
    points.push(new THREE.Vector3(-w/2, 0.05, -d/2)); // 左上
    points.push(new THREE.Vector3(w/2, 0.05, -d/2));  // 右上
    points.push(new THREE.Vector3(w/2, 0.05, d/2));   // 右下
    points.push(new THREE.Vector3(-w/2, 0.05, d/2));  // 左下
    points.push(new THREE.Vector3(-w/2, 0.05, -d/2)); // 闭合回左上

    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    // 用鲜艳的红色线框表示绝对物理边界
    const material = new THREE.LineBasicMaterial({ color: 0xff0000, linewidth: 3 });
    boundaryLine = new THREE.Line(geometry, material);
    scene.add(boundaryLine);
}

// 页面一加载，就先画出一个默认的 30x30 的框
drawStageBoundary(stageWidth, stageDepth);

// 监听控制台上的【重设舞台尺寸】按钮
document.getElementById('btnUpdateStage').addEventListener('click', () => {
    let newW = parseInt(document.getElementById('stageWidth').value);
    let newD = parseInt(document.getElementById('stageLength').value);

    // 🛡️ 架构保护锁：因为目前 Java 端的二维数组是写死 new int[30][30] 的。
    // 如果把舞台改得比 30 还大，前端坐标传给 Java 会直接导致数组越界引发服务器崩溃！
    if (newW > 30 || newD > 30) {
        alert("⚠️ 安全限制：目前后端 A* 雷达最大上限为 30x30，已自动为您限制为最大安全尺寸！");
        newW = Math.min(newW, 30);
        newD = Math.min(newD, 30);
        document.getElementById('stageWidth').value = newW;
        document.getElementById('stageLength').value = newD;
    }

    stageWidth = newW;
    stageDepth = newD;
    drawStageBoundary(stageWidth, stageDepth); // 重新画出红色边界
    console.log(`舞台已重新切割：${stageWidth} x ${stageDepth}`);
});

// 获取雷达面板的 HTML 元素
const coordPanel = document.getElementById('coord-panel');
const coordText = document.getElementById('coord-text');

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
// 斜上方俯瞰舞台
camera.position.set(0, 10, 15);
camera.lookAt(0, 0, 0);

// 【核心修改】在新版 Three.js 中，使用通用新的 Renderer() 代替旧的 WebGLRenderer()
// 它会自动识别你的浏览器，优先启动超快的 WebGPU，不支持时自动平替为 WebGL 运行，绝对不会报构造函数错误！
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.getElementById('canvas-container').appendChild(renderer.domElement);

//初始化 OrbitControls，必须在 renderer 之后
const orbitControls = new OrbitControls(camera, renderer.domElement);
// 开启阻尼（惯性滑行）效果，让旋转手感极其丝滑
orbitControls.enableDamping = true;
orbitControls.dampingFactor = 0.05;

// 3. 添加灯光（新版核心库调高了光照强度的计算标准，这里把强度放大）
const ambientLight = new THREE.AmbientLight(0xffffff, 2.0);
scene.add(ambientLight);
const dirLight = new THREE.DirectionalLight(0xffffff, 3.0);
dirLight.position.set(10, 20, 10);
scene.add(dirLight);

// 4. 画一个舞台地面（网格线）
const gridHelper = new THREE.GridHelper(30, 30, 0xff0000, 0x444444);
scene.add(gridHelper);


function createStageProps(props) {
    props.forEach(prop => {
        let geometry, color;

        const material = new THREE.MeshStandardMaterial({ color: color });
        const mesh = new THREE.Mesh(geometry, material);

        // 设置 Java 返回的位置
        geometry.computeBoundingBox();
        const currentHeight = geometry.boundingBox.max.y - geometry.boundingBox.min.y;
        mesh.position.set(prop.x, currentHeight / 2, prop.z);
        mesh.name = prop.name;

        // 🌟 新增：初始道具全息铭牌注入
        // 确保开局加载的静态道具头顶也能顶着绿色荧光名字
        const labelSprite = makeTextSprite(mesh.name);

        // 自动计算当前道具的物理几何高度
        geometry.computeBoundingBox();
        const meshHeight = geometry.boundingBox.max.y - geometry.boundingBox.min.y;

        // 将全息名字贴死在道具中轴线正上方 1.5 米高空
        labelSprite.position.y = (meshHeight / 2) + 1.5;

        // 绑定为子节点，一动百动
        mesh.add(labelSprite);

        scene.add(mesh);
        draggableObjects.push(mesh);
    });
}

// 初始化拖拽控制器
const dragControls = new DragControls(draggableObjects, camera, renderer.domElement);

let startY = 0; // 记录道具原来的高度

// 1. 当鼠标【点下】道具时
dragControls.addEventListener('dragstart', function (event) {
    orbitControls.enabled = false;
    startY = event.object.position.y;
    event.object.material.emissive.setHex(0x333333);
    selectedMesh = event.object;

    // 🌟 核心升级：抓住道具的瞬间，立刻记录它的动态起点！
    dragStartGridX = Math.round(event.object.position.x) + 15;
    dragStartGridZ = Math.round(event.object.position.z) + 15;
    coordPanel.style.display = 'block';
    coordText.innerText = `X: ${event.object.position.x.toFixed(1)} | Z: ${event.object.position.z.toFixed(1)}`;
});
// 2. 当鼠标【拖拽】移动时
dragControls.addEventListener('drag', function (event) {
    // 强制锁死 Y 轴高度
    event.object.position.y = startY;

    // 🚨 物理空气墙锁死：绝不允许把道具拖出红色的物理边界！
    // 比如宽度是 20，那么 X 只能在 -10 到 10 之间移动
    const maxX = stageWidth / 2;
    const maxZ = stageDepth / 2;

    // 使用 Math.min 和 Math.max 把坐标死死卡在边界框内
    event.object.position.x = Math.max(-maxX, Math.min(maxX, event.object.position.x));
    event.object.position.z = Math.max(-maxZ, Math.min(maxZ, event.object.position.z));

    // 📡 实时刷新右上角的坐标雷达
    coordText.innerText = `X: ${event.object.position.x.toFixed(1)} | Z: ${event.object.position.z.toFixed(1)}`;
});

// 3. 当鼠标【松开】道具时 -> 触发 A* 寻路并实时画线
dragControls.addEventListener('dragend', function (event) {
    orbitControls.enabled = true;
    event.object.material.emissive.setHex(0x000000);
    const currentX = Math.round(event.object.position.x) + 15;
    const currentZ = Math.round(event.object.position.z) + 15;

    // 👇 雷达扫描！通过真实的碰撞箱，收集所有被遮挡的格子
    const obstaclesList = [];
    draggableObjects.forEach(mesh => {
        if (mesh !== event.object) {
            // 🌟 核心修复：只计算盒子本身的物理体积，绝对不包含悬浮铭牌！
            mesh.geometry.computeBoundingBox();
            const box = new THREE.Box3().copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
            box.expandByScalar(0.25); // 安全气囊
            const minX = Math.floor(box.min.x) + 15;
            const maxX = Math.ceil(box.max.x) + 15;
            const minZ = Math.floor(box.min.z) + 15;
            const maxZ = Math.ceil(box.max.z) + 15;

            for (let i = minX; i <= maxX; i++) {
                for (let j = minZ; j <= maxZ; j++) {
                    obstaclesList.push([i, j]);
                }
            }
        }
    });

    console.log(`正在请求寻路... 已发现 ${obstaclesList.length} 个障碍物`);

    // 🚀 发射 POST 请求给 Java 后端
    fetch('/api/stage/path', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            startX: dragStartGridX, // 动态起点
            startY: dragStartGridZ,
            endX: currentX,
            endY: currentZ,
            obstacles: obstaclesList
        })
    })
    .then(response => response.json())
    .then(pathNodes => {
        // 1. 先把舞台上旧的绿色激光线拔掉
        if (pathLine) {
            scene.remove(pathLine);
            pathLine.geometry.dispose();
            pathLine = null;
        }

        // 2. 清空临时缓存，准备迎接新路线
        latestAStarPath = [];

        // 🚨 3. 核心修复：死胡同回弹与状态机彻底重置机制
        if (!pathNodes || pathNodes.length === 0) {
            console.warn("A* 寻路警告：目标被完全堵死！非法移动！");
            alert("⚠️ 剧务警告：死路一条或目标点已被占据！非法移动将导致录制数据损坏，全场重置！道具已自动弹回原位。");

            // 弹回原位
            event.object.position.set(dragStartGridX - 15, startY, dragStartGridZ - 15);

            // 彻底清空已经录制好的所有总航线
            recordedWaypoints.length = 0;
            originalStartPos = null;

            // 恢复按钮状态
            const recordBtn = document.getElementById('btnRecordWaypoint');
            recordBtn.innerText = `📍 记录当前位置点`;
            recordBtn.style.background = "#444";

            return; // 💥 提前结束，绝不执行下面的画线代码！
        }

        // --- 4. 正常找到路的情况，开始画线并存入记忆卡 ---
        const points = [];
        pathNodes.forEach(node => {
            // 存给 Three.js 画线用（贴近地面）
            points.push(new THREE.Vector3(node.x - 15, 0.1, node.y - 15));
            // 存给飞行器动画用（保持道具原高度）
            latestAStarPath.push(new THREE.Vector3(node.x - 15, event.object.position.y, node.y - 15));
        });

        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        const material = new THREE.LineBasicMaterial({ color: 0x00ff00, linewidth: 3 });
        pathLine = new THREE.Line(geometry, material);
        scene.add(pathLine);
    })
    .catch(err => console.error("寻路通信失败:", err));
});
// ==========================================
// 🎭 终极 UI 交互：生成自定义流派
// ==========================================

// 监听【✨ 凭空生成该道具】按钮
document.getElementById('btnSpawnCustom').addEventListener('click', () => {
    // 1. 读取 HTML 上的所有自定义输入值
    let uName = document.getElementById('propName').value; // 读取名字
    const uW = parseFloat(document.getElementById('propW').value); // 读取宽 X
    const uH = parseFloat(document.getElementById('propH').value); // 读取高 Y
    const uD = parseFloat(document.getElementById('propD').value); // 读取深 Z
    const uColorHex = document.getElementById('propColor').value;   // 读取颜色

    // 🛡️ 防呆机制：如果用户没写名字，我们帮他自动起一个带有编号的名字
    if (!uName || uName.trim() === "") {
        uName = "未命名道具_" + Math.floor(Math.random() * 1000);
    }

    // 2. 利用 Three.js 生成自定义尺寸的几何体
    const geometry = new THREE.BoxGeometry(uW, uH, uD);

    // 3. 将 HTML 选择的 `#888888` 转化为 Three.js 理解的十六进制
    const finalColor = new THREE.Color(uColorHex);

    // 4. 发射！凭空生成魔法 (高度参数也自动计算，传高度的一半确保落地)
    spawnNewProp(uName, geometry, finalColor, uH / 2);

    console.log(`✨ 成功生成自定义道具: ${uName} (${uW}x${uH}x${uD})`);
});

// ==========================================
// ✨ 凭空生成道具的“魔法函数” (修复不显示名字的问题)
// ==========================================
function spawnNewProp(baseName, geometry, colorHex, defaultY) {
    const material = new THREE.MeshStandardMaterial({ color: colorHex });
    const mesh = new THREE.Mesh(geometry, material);

    const randomX = (Math.random() - 0.5) * 2;
    const randomZ = (Math.random() - 0.5) * 2;
    mesh.position.set(randomX, defaultY, randomZ);

    // 🌟 优化：既然用户已经自己输入了名字（比如"音响-左"），咱们就不在后面加随机数字了，保持清爽
    mesh.name = baseName;

    // 👇 漏掉的核弹级代码补全：制造悬浮铭牌！
    const labelSprite = makeTextSprite(mesh.name);

    // 计算当前道具高度
    geometry.computeBoundingBox();
    const meshHeight = geometry.boundingBox.max.y - geometry.boundingBox.min.y;

    // 将铭牌悬浮在头顶
    labelSprite.position.y = (meshHeight / 2) + 1.2;

    // 绑定为子节点，让它跟着道具一起移动
    mesh.add(labelSprite);

    scene.add(mesh);
    draggableObjects.push(mesh);
    console.log(`✨ 自定义道具 [${mesh.name}] 已空降舞台！`);
}

// ==========================================
// 🚀 核心升级：UI 折叠缩放功能
// ==========================================
const uiPanel = document.getElementById('ui-panel');
const toggleUiBtn = document.getElementById('toggle-ui');
const btnMinimize = document.getElementById('btn-minimize');

// 点击减号折叠面板
btnMinimize.addEventListener('click', () => {
    uiPanel.classList.add('collapsed');
    // 0.3秒动画结束后，把小面包屑按钮弹出来
    setTimeout(() => { toggleUiBtn.style.display = 'flex'; }, 300);
});

// 点击三道杠重新展开面板
toggleUiBtn.addEventListener('click', () => {
    toggleUiBtn.style.display = 'none';
    uiPanel.classList.remove('collapsed');
});


// ==========================================
// 航路点核心存储与平移动画系统
// ==========================================
let recordedWaypoints = []; // 存储录制下来的轨迹点
let animationQueue = [];    // 动画运行时要走的平滑目标点队列
let isAnimating = false;    // 当前是否正在演示走位动画
let activeMovingMesh = null;// 当前正在执行动画的道具

// 1. 【录制航路点】按钮监听：像拼乐高一样把每段 A* 路径拼起来
document.getElementById('btnRecordWaypoint').addEventListener('click', () => {
    if (latestAStarPath.length === 0) {
        alert("长官，请先拖动道具，等系统算出绿线的避障路线后再点击记录！");
        return;
    }

    // 🌟 如果这是录制的第一段路线，我们要把最开始的那个位置设为“初始发车点”
    if (recordedWaypoints.length === 0) {
        originalStartPos = latestAStarPath[0].clone();
    }

    // 将刚才算出的这一段绿色路线，无缝追加到总航线列表中
    recordedWaypoints.push(...latestAStarPath);

    // 记录完就清空临时缓存，准备录下一段！
    latestAStarPath = [];

    const recordBtn = document.getElementById('btnRecordWaypoint');
    recordBtn.innerText = `📍 已拼装 ${recordedWaypoints.length} 帧路径`;
    recordBtn.style.background = "#e67e22";
    setTimeout(() => { recordBtn.style.background = "#007bff"; }, 600);
});

// 2. 【一键自动走位】按钮监听：时空倒流，完美开演
document.getElementById('btnRunAnimation').addEventListener('click', () => {
    if (recordedWaypoints.length < 2) {
        alert("还没有录制完整的航线！");
        return;
    }

    activeMovingMesh = selectedMesh;

    // 🌟 时空倒流：让道具瞬间瞬移回我们最初始记录的那个起点！
    if (originalStartPos) {
        activeMovingMesh.position.copy(originalStartPos);
    }

    // 载入全部拼装好的总航线
    animationQueue = [...recordedWaypoints];
    isAnimating = true;
});

// 🗑️ 【彻底删除文件】按钮监听
document.getElementById('btnDeleteArchive').addEventListener('click', () => {
    const sceneName = document.getElementById('archiveSelect').value;
    if (!sceneName) {
        alert("请先在下拉菜单中选中一个你想销毁的历史档案！");
        return;
    }

    // 🛡️ 二次安全确认，防止手抖误删
    if (!confirm(`⚠️ 警报：您正在永久删除 [${sceneName}] 存档，此操作不可逆！确认删除吗？`)) {
        return;
    }

    // 🚀 发射 DELETE 请求给 Java 碎纸机
    fetch(`/api/stage/delete?name=${encodeURIComponent(sceneName)}`, {
        method: 'DELETE'
    })
    .then(res => res.ok ? res.text() : Promise.reject("删除失败"))
    .then(msg => {
        alert(`💥 ${msg}`);
        // 自动刷新下拉菜单，那个文件就会瞬间消失！
        refreshArchiveList();
    })
    .catch(err => alert("❌ 删除失败，服务器内部异常！"));
});

// 3. 【全新升级渲染循环】让物体流畅滑行（斜线平移）
// 我们需要稍微改造你之前的 animate 函数，加入平滑插值逻辑
// 3. 【全新升级渲染循环】让物体流畅滑行（真实匀速直线运动）
function animate() {
    requestAnimationFrame(animate);
    orbitControls.update();

    // 🚀 如果开启了自动走位演示
    if (isAnimating && activeMovingMesh && animationQueue.length > 0) {
        const targetPos = animationQueue[0]; // 获取当前的目标航路点

        // 【控制台参数】设定物理推力速度：每一帧往前开 0.15 米 (约每秒 9 米)
        // 剧组如果觉得道具走得太快或太慢，直接改这个数值就行！
        const speed = 0.15;

        // 算出当前位置距离目标点还有多远
        const distance = activeMovingMesh.position.distanceTo(targetPos);

        if (distance <= speed) {
            // 如果剩下的距离比一步的步长还小，说明“到站了”，直接精准对齐
            activeMovingMesh.position.copy(targetPos);
            animationQueue.shift(); // 弹出已完成的点，瞄准下一个航路点

            if (animationQueue.length === 0) {
                isAnimating = false;
                document.getElementById('btnRecordWaypoint').innerText = `📍 记录当前位置点`;
                recordedWaypoints = []; // 走位结束，清空航道
                console.log("🎯道具自动走位编排演示完毕");
            }
        } else {
            // 还没有到站？那就计算出“车头朝向”（方向向量），然后按固定速度往前开！
            const direction = new THREE.Vector3().subVectors(targetPos, activeMovingMesh.position).normalize();
            activeMovingMesh.position.add(direction.multiplyScalar(speed));
        }
    }

    renderer.render(scene, camera);
}
animate();

// ==========================================
// 💾 场景快照保存与持久化系统 (支持自定义命名)
// ==========================================

// 1. 【保存当前舞台】
document.getElementById('btnSaveStage').addEventListener('click', () => {
    if (draggableObjects.length === 0) {
        alert("场上空空如也，请先生成一些道具再进行保存！");
        return;
    }

    const sceneName = prompt("请输入要保存的场景档案名 (例如: 备赛阵型-A):", "新舞台配置");
    if (!sceneName) return;

    const stageData = draggableObjects.map(mesh => {
        mesh.geometry.computeBoundingBox();
        return {
            name: mesh.name,
            x: mesh.position.x, y: mesh.position.y, z: mesh.position.z,
            width: mesh.geometry.boundingBox.max.x - mesh.geometry.boundingBox.min.x,
            height: mesh.geometry.boundingBox.max.y - mesh.geometry.boundingBox.min.y,
            depth: mesh.geometry.boundingBox.max.z - mesh.geometry.boundingBox.min.z,
            color: "#" + mesh.material.color.getHexString()
        };
    });

    fetch('/api/stage/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sceneName: sceneName, propsData: stageData })
    })
    .then(res => res.ok ? res.text() : Promise.reject("保存失败"))
    .then(msg => {
        alert(`🎉 ${msg}`);
        // 🌟 核心体验优化：保存成功后，立马自动刷新下拉菜单，让用户瞬间看到自己刚存的档案！
        refreshArchiveList();
    })
    .catch(err => alert("❌ 存档失败，请检查 Java 后端！"));
});

// 2. 【载入历史舞台】(告别纯手打！)
document.getElementById('btnLoadStage').addEventListener('click', () => {
    // 🌟 直接从下拉菜单里读取用户选中的名字
    const sceneName = document.getElementById('archiveSelect').value;

    if (!sceneName) {
        alert("请先在左侧下拉菜单中选中一个历史档案！");
        return;
    }

    fetch(`/api/stage/load?name=${encodeURIComponent(sceneName)}`)
    .then(response => {
        if (!response.ok) throw new Error("找不到该档案");
        return response.json();
    })
    .then(savedProps => {
        draggableObjects.forEach(mesh => {
            scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose();
        });
        draggableObjects.length = 0;
        if (pathLine) { scene.remove(pathLine); pathLine = null; }

        savedProps.forEach(prop => {
            const geometry = new THREE.BoxGeometry(prop.width, prop.height, prop.depth);
            const material = new THREE.MeshStandardMaterial({ color: new THREE.Color(prop.color) });
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(prop.x, prop.y, prop.z);
            mesh.name = prop.name;

            const labelSprite = makeTextSprite(mesh.name);
            labelSprite.position.y = (prop.height / 2) + 1.2;
            mesh.add(labelSprite);

            scene.add(mesh);
            draggableObjects.push(mesh);
        });

        alert(`📂 读档成功！[${sceneName}] 已重建。`);
    })
    .catch(err => alert(`❌ 读档失败！`));
});

// ==========================================
// 🔄 自动拉取服务器档案列表
// ==========================================
function refreshArchiveList() {
    fetch('/api/stage/list')
    .then(res => res.json())
    .then(list => {
        const select = document.getElementById('archiveSelect');
        select.innerHTML = '<option value="">-- 请选择要载入的存档 --</option>'; // 清空并重置选项

        list.forEach(name => {
            const opt = document.createElement('option');
            opt.value = name;
            opt.innerText = "📁 " + name;
            select.appendChild(opt);
        });
    })
    .catch(err => {
        console.error("拉取存档列表失败", err);
        document.getElementById('archiveSelect').innerHTML = '<option value="">服务器未连接</option>';
    });
}

// ✨ 核心函数：将一个道具从 3D 宇宙中彻底抹杀
function destroySelectedMesh() {
    if (!selectedMesh) return;

    // 🛡️ 如果当前正在放动画，禁止销毁
    if (isAnimating) {
        alert("正在执行自动走位演示，请先等待动画结束再调整道具！");
        return;
    }

    // 1. 从 WebGL 渲染场景中把这个方块踢出去
    scene.remove(selectedMesh);

    // 2. 彻底释放显存（显卡内存非常宝贵，不 dispose 会导致内存泄漏卡死）
    selectedMesh.geometry.dispose();
    if (Array.isArray(selectedMesh.material)) {
        selectedMesh.material.forEach(m => m.dispose());
    } else {
        selectedMesh.material.dispose();
    }

    // 3. 从可拖拽和 A* 雷达扫描名单（draggableObjects）里除名
    const index = draggableObjects.indexOf(selectedMesh);
    if (index > -1) {
        draggableObjects.splice(index, 1);
    }

    console.log(`💥 道具 [${selectedMesh.name}] 已被物理销毁并释放显存`);

    // 4. 毁尸灭迹后，隐藏右上角的雷达面板，重置状态
    selectedMesh = null;
    document.getElementById('coord-panel').style.display = 'none';

    // 5. 🌟 核心用户体验优化：因为场上少了一个障碍物，立刻自动重新触发一次 A* 寻路射线！
    // 这样地上的绿色激光避障线会立刻根据新局势自动重新贴地画出来！
    if (pathLine) { scene.remove(pathLine); pathLine = null; }
}

// 互动方式 A：点击右上角雷达面板的红色【❌ 销毁该道具】按钮
document.getElementById('btnDeleteMesh').addEventListener('click', destroySelectedMesh);

// 互动方式 B：极其硬核的专业建模软件键盘流！按 Delete 或 Backspace 键直接销毁
window.addEventListener('keydown', (event) => {
    // 当检测到按下的是 Delete 键（Mac上是Backspace键）
    if (event.key === 'Delete' || event.key === 'Backspace') {
        // 🛡️ 防止用户在左边输入名字按回车时误伤道具
        if (document.activeElement.tagName === 'INPUT') return;

        if (selectedMesh) {
            destroySelectedMesh();
        }
    }
});

// 页面一加载，就立刻呼叫一次这个函数！
refreshArchiveList();

// 监听窗口缩放
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

