package stage_manager.demo;

public class PathRequest {
    private int startX;
    private int startY;
    private int endX;
    private int endY;

    // 👇 新增：用来接收前端发来的障碍物坐标列表，格式类似 [[10,15], [12,18]]
    private int[][] obstacles;

    public int getStartX() { return startX; }
    public void setStartX(int startX) { this.startX = startX; }
    public int getStartY() { return startY; }
    public void setStartY(int startY) { this.startY = startY; }
    public int getEndX() { return endX; }
    public void setEndX(int endX) { this.endX = endX; }
    public int getEndY() { return endY; }
    public void setEndY(int endY) { this.endY = endY; }

    // 👇 新增的 Getter 和 Setter
    public int[][] getObstacles() { return obstacles; }
    public void setObstacles(int[][] obstacles) { this.obstacles = obstacles; }
}