package stage_manager.demo;

import java.util.ArrayList;

public class AStarPathfinder {
    ArrayList<Node> openList = new ArrayList<>();
    ArrayList<Node> closedList = new ArrayList<>();
    public Node getMinFNode() {
        // 1. 如果列表是空的，直接返回 null（防御性编程，防止越界报错）
        if (openList.isEmpty()) {
            return null;
        }

        // 2. 假设第一个节点就是 F 最小的
        Node minNode = openList.get(0);

        // 3. 遍历剩下的节点进行比较
        for (int i = 1; i < openList.size(); i++) {
            // 如果发现某个邻居格子的 F 值比目前已知的还要小
            if (openList.get(i).getF() < minNode.getF()) {
                minNode = openList.get(i); // 更新当前的“潜力股”节点
            }
        }

        return minNode; // 把这个最优的节点返回出去，作为 AI 的下一步
    }
    public ArrayList<Node> findPath(int[][] map, int startX, int startY, int endX, int endY) {
        // 🚀 1. 扩充雷达：前 4 个是上下左右，后 4 个是左上、右上、左下、右下
        int[] dx = {0, 0, -1, 1, -1, 1, -1, 1};
        int[] dy = {-1, 1, 0, 0, -1, -1, 1, 1};

        openList.clear();
        closedList.clear();

        Node startNode = new Node(startX, startY);
        // 起点初始化时 G 值为 0
        startNode.setG(0);
        openList.add(startNode);

        while (!openList.isEmpty()) {
            Node currentNode = getMinFNode();

            if (currentNode.getX() == endX && currentNode.getY() == endY) {
                ArrayList<Node> finalPath = new ArrayList<>();
                Node temp = currentNode;
                while (temp != null) {
                    finalPath.add(0, temp);
                    temp = temp.parent;
                }
                return finalPath;
            }

            openList.remove(currentNode);
            closedList.add(currentNode);

            // 🚀 2. 雷达扫描范围从 4 扩大到 8！
            for (int i = 0; i < 8; i++) {
                int nx = currentNode.getX() + dx[i];
                int ny = currentNode.getY() + dy[i];

                if (nx < 0 || nx >= map.length || ny < 0 || ny >= map[0].length) continue;
                if (map[nx][ny] == 1) continue;

                // 🛡️ 3. 物理学防穿模护盾（防切角）
                // 如果当前正在尝试走斜线 (i >= 4)
                if (i >= 4) {
                    // 检查它旁边的两个直角格子是不是墙。如果是，说明这里是个“夹角缝隙”，不能硬挤！
                    if (map[currentNode.getX()][ny] == 1 || map[nx][currentNode.getY()] == 1) {
                        continue;
                    }
                }

                Node neighbor = new Node(nx, ny);
                if (closedList.contains(neighbor)) continue;

                // 🚀 4. 几何物理距离的真实代价换算
                // 直走代价为 10，斜走代价为 14 (约等于 10 * 根号2)
                int moveCost = (i < 4) ? 10 : 14;

                if (!openList.contains(neighbor)) {
                    neighbor.parent = currentNode;
                    neighbor.setG(currentNode.getG() + moveCost);

                    // 因为 G 值放大了 10 倍，启发函数 H 也必须同步放大 10 倍，否则 AI 会变成“无头苍蝇”
                    neighbor.setH((Math.abs(nx - endX) + Math.abs(ny - endY)) * 10);
                    neighbor.setF(neighbor.getG() + neighbor.getH());

                    openList.add(neighbor);
                }
                // 【进阶补丁】：如果你发现已经存在的节点，有一条更近的路（G值更小），则更新它
                else {
                    for (Node n : openList) {
                        if (n.getX() == nx && n.getY() == ny) {
                            if (currentNode.getG() + moveCost < n.getG()) {
                                n.setG(currentNode.getG() + moveCost);
                                n.setF(n.getG() + n.getH());
                                n.parent = currentNode;
                            }
                            break;
                        }
                    }
                }
            }
        }
        return null;
    }
}
